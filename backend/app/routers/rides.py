import random
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_current_user, mask_phone_number, require_roles
from app.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.schemas.ride import (
    RideCreate,
    RideDetailResponse,
    RideStartRequest,
    RideUpdateStatus,
)
from app.schemas.serializers import serialize_ride_detail
from app.websocket import ws_manager

router = APIRouter(prefix="/rides", tags=["Rides"])


def generate_pin_code() -> str:
    """Generate a random 4-digit verification PIN."""
    return f"{random.randint(1000, 9999)}"


def _role_str(user: User) -> str:
    return user.role.value if hasattr(user.role, "value") else str(user.role)


@router.post("/", response_model=RideDetailResponse, status_code=status.HTTP_201_CREATED)
def create_ride(
    ride_in: RideCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.PASSENGER, UserRole.ADMIN)),
):
    """
    Create a new Peshawar ride or Local Delivery / Parcel request.
    Passenger phone number is masked in global dispatch broadcasts until bid acceptance.
    """
    if _role_str(current_user) == UserRole.PASSENGER.value:
        passenger = current_user
    else:
        target_id = ride_in.passenger_id or current_user.id
        passenger = db.query(User).filter(User.id == target_id).first()
        if not passenger:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Passenger with id {target_id} not found.",
            )

    # Strict Gender Enforcement: Only female passengers may enable Women Safe Mode
    if ride_in.women_safe_mode and (passenger.gender or "").lower() != "female":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Women Safe Mode is only available for female passengers.",
        )

    # Prevent duplicate open active requests for the same passenger by cancelling stale REQUESTED/BIDDING rides
    stale_open_rides = (
        db.query(Ride)
        .filter(
            Ride.passenger_id == passenger.id,
            Ride.status.in_([RideStatus.REQUESTED, RideStatus.BIDDING]),
        )
        .all()
    )
    for stale in stale_open_rides:
        stale.status = RideStatus.CANCELLED
        ws_manager.broadcast_sync(
            None,
            {"event": "RIDE_CANCELLED", "ride_id": stale.id, "status": RideStatus.CANCELLED.value},
        )

    pin = ride_in.pin_code or generate_pin_code()
    service_type = "parcel" if (ride_in.service_type or "").lower() == "parcel" else "ride"

    db_ride = Ride(
        passenger_id=passenger.id,
        pickup_location=ride_in.pickup_location,
        dropoff_location=ride_in.dropoff_location,
        initial_offer=ride_in.initial_offer,
        pin_code=pin,
        status=RideStatus.REQUESTED,
        women_safe_mode=ride_in.women_safe_mode,
        is_emergency=ride_in.is_emergency,
        service_type=service_type,
        parcel_details=ride_in.parcel_details,
    )
    db.add(db_ride)
    db.commit()
    db.refresh(db_ride)

    # Broadcast new ride to driver dispatch stream with MASKED passenger phone and passenger gender
    ws_manager.broadcast_sync(
        None,
        {
            "event": "RIDE_REQUESTED",
            "ride": {
                "id": db_ride.id,
                "passenger_id": db_ride.passenger_id,
                "pickup_location": db_ride.pickup_location,
                "dropoff_location": db_ride.dropoff_location,
                "initial_offer": db_ride.initial_offer,
                "status": RideStatus.REQUESTED.value,
                "pin_code": db_ride.pin_code,
                "women_safe_mode": db_ride.women_safe_mode,
                "is_emergency": db_ride.is_emergency,
                "service_type": db_ride.service_type,
                "parcel_details": db_ride.parcel_details,
                "passenger": {
                    "id": passenger.id,
                    "name": passenger.name,
                    "gender": passenger.gender,
                    "phone_number": mask_phone_number(passenger.phone_number),
                    "rating": passenger.rating,
                },
            },
        },
    )

    return serialize_ride_detail(db_ride, reveal_phones=False)


@router.get("/available", response_model=List[RideDetailResponse])
def get_available_rides(
    driver_id: Optional[int] = Query(None, description="Optional driver ID (Admin only; ignored for authenticated drivers)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DRIVER, UserRole.ADMIN)),
):
    """
    Get all open ride requests (REQUESTED / BIDDING) for drivers.
    Strict Female-to-Female & WSM Guard:
      - Female drivers (e.g., Ayesha): ONLY see rides requested by FEMALE passengers (all male passenger rides are hidden).
        Unverified female drivers also cannot see WSM rides until KYC verified.
      - Male drivers (e.g., Khan): NEVER see rides where women_safe_mode == True.
    Privacy Guard:
      - Passenger phone numbers are strictly masked pre-acceptance.
    """
    query = db.query(Ride).filter(
        Ride.status.in_([RideStatus.REQUESTED, RideStatus.BIDDING])
    )

    if _role_str(current_user) == UserRole.DRIVER.value:
        driver = current_user
    elif driver_id is not None:
        driver = db.query(User).filter(User.id == driver_id).first()
    else:
        driver = None

    is_female_driver = bool(driver and (driver.gender or "").lower() == "female")
    is_verified_female_driver = bool(
        is_female_driver and driver and driver.is_verified and driver.is_active
    )

    if is_female_driver:
        # Female drivers ONLY see rides from female passengers
        query = query.join(User, Ride.passenger_id == User.id).filter(
            func.lower(User.gender) == "female"
        )
        if not is_verified_female_driver:
            query = query.filter(Ride.women_safe_mode == False)
    else:
        # Male drivers (or fallback) NEVER see Women Safe Mode rides
        query = query.filter(Ride.women_safe_mode == False)

    rides = (
        query.order_by(Ride.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [serialize_ride_detail(r, reveal_phones=False) for r in rides]


@router.get("/active", response_model=Optional[RideDetailResponse])
def get_active_ride(
    driver_id: Optional[int] = Query(None),
    passenger_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Get the single latest active ride for the authenticated passenger or driver.
    Phone numbers are masked pre-acceptance and revealed only once ACCEPTED or ONGOING.
    """
    role = _role_str(current_user)
    query = db.query(Ride)

    if role == UserRole.DRIVER.value:
        query = query.filter(
            Ride.driver_id == current_user.id,
            Ride.status.in_([RideStatus.ACCEPTED, RideStatus.ONGOING]),
        )
    elif role == UserRole.PASSENGER.value:
        query = query.filter(
            Ride.passenger_id == current_user.id,
            Ride.status.in_([
                RideStatus.REQUESTED,
                RideStatus.BIDDING,
                RideStatus.ACCEPTED,
                RideStatus.ONGOING,
            ]),
        )
    else:
        if driver_id is not None:
            query = query.filter(
                Ride.driver_id == driver_id,
                Ride.status.in_([RideStatus.ACCEPTED, RideStatus.ONGOING]),
            )
        elif passenger_id is not None:
            query = query.filter(
                Ride.passenger_id == passenger_id,
                Ride.status.in_([
                    RideStatus.REQUESTED,
                    RideStatus.BIDDING,
                    RideStatus.ACCEPTED,
                    RideStatus.ONGOING,
                ]),
            )
        else:
            query = query.filter(
                Ride.status.in_([RideStatus.ACCEPTED, RideStatus.ONGOING])
            )

    ride = query.order_by(Ride.created_at.desc()).first()
    if not ride:
        return None
    return serialize_ride_detail(ride)


@router.get("/", response_model=List[RideDetailResponse])
def get_rides(
    status_filter: Optional[RideStatus] = Query(None, alias="status"),
    driver_id: Optional[int] = Query(None),
    passenger_id: Optional[int] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List rides scoped by RBAC role."""
    role = _role_str(current_user)
    query = db.query(Ride)
    if role == UserRole.PASSENGER.value:
        query = query.filter(Ride.passenger_id == current_user.id)
    elif role == UserRole.DRIVER.value:
        query = query.filter(Ride.driver_id == current_user.id)
    else:
        if driver_id is not None:
            query = query.filter(Ride.driver_id == driver_id)
        if passenger_id is not None:
            query = query.filter(Ride.passenger_id == passenger_id)

    if status_filter:
        query = query.filter(Ride.status == status_filter)

    rides = query.order_by(Ride.created_at.desc()).offset(skip).limit(limit).all()
    is_admin = role == UserRole.ADMIN.value
    return [
        serialize_ride_detail(
            r,
            reveal_phones=(
                (r.status in [RideStatus.ACCEPTED, RideStatus.ONGOING])
                or (is_admin and r.is_emergency)
            ),
        )
        for r in rides
    ]


@router.get("/{ride_id}", response_model=RideDetailResponse)
def get_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch ride details with privacy-aware phone masking."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    is_admin = _role_str(current_user) == UserRole.ADMIN.value
    reveal = (
        ride.status in [RideStatus.ACCEPTED, RideStatus.ONGOING]
        or (is_admin and ride.is_emergency)
    )
    return serialize_ride_detail(ride, reveal_phones=reveal)


@router.post("/{ride_id}/start", response_model=RideDetailResponse)
def start_ride(
    ride_id: int,
    payload: RideStartRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DRIVER, UserRole.ADMIN)),
):
    """Verify passenger 4-digit PIN and transition ACCEPTED ride to ONGOING."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    if _role_str(current_user) == UserRole.DRIVER.value and ride.driver_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned driver can start this ride.",
        )

    if ride.status == RideStatus.ONGOING:
        return serialize_ride_detail(ride, reveal_phones=True)

    if ride.status != RideStatus.ACCEPTED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot start ride in '{ride.status}' status. Ride must be ACCEPTED first.",
        )

    if ride.pin_code != payload.pin_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification PIN. Verification failed.",
        )

    ride.status = RideStatus.ONGOING
    db.commit()
    db.refresh(ride)

    ws_manager.broadcast_sync(ride.id, {"event": "PIN_VERIFIED", "ride_id": ride.id, "status": "ONGOING"})
    ws_manager.broadcast_sync(ride.id, {"event": "RIDE_STARTED", "ride_id": ride.id, "status": "ONGOING"})
    ws_manager.broadcast_sync(None, {"event": "RIDE_UPDATED", "ride_id": ride.id, "status": "ONGOING"})

    return serialize_ride_detail(ride, reveal_phones=True)


@router.post("/{ride_id}/complete", response_model=RideDetailResponse)
def complete_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Complete the ride upon reaching destination."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    role = _role_str(current_user)
    if role != UserRole.ADMIN.value and current_user.id not in (ride.passenger_id, ride.driver_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to complete this ride.",
        )

    if ride.status not in [RideStatus.ONGOING, RideStatus.ACCEPTED]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot complete ride with status '{ride.status}'. Ride must be ONGOING.",
        )

    ride.status = RideStatus.COMPLETED
    db.commit()
    db.refresh(ride)

    ws_manager.broadcast_sync(ride.id, {"event": "RIDE_COMPLETED", "ride_id": ride.id, "status": "COMPLETED"})
    ws_manager.broadcast_sync(None, {"event": "RIDE_UPDATED", "ride_id": ride.id, "status": "COMPLETED"})

    return serialize_ride_detail(ride, reveal_phones=False)


@router.patch("/{ride_id}/status", response_model=RideDetailResponse)
def update_ride_status(
    ride_id: int,
    update_data: RideUpdateStatus,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update ride status (e.g., cancel ride by passenger/driver/admin)."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    role = _role_str(current_user)
    if role != UserRole.ADMIN.value and current_user.id not in (ride.passenger_id, ride.driver_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to update this ride.",
        )

    ride.status = update_data.status
    if update_data.driver_id is not None and role == UserRole.ADMIN.value:
        ride.driver_id = update_data.driver_id
    if update_data.final_fare is not None and role == UserRole.ADMIN.value:
        ride.final_fare = update_data.final_fare

    db.commit()
    db.refresh(ride)

    status_val = ride.status.value if hasattr(ride.status, "value") else str(ride.status)
    event_name = "RIDE_CANCELLED" if status_val == RideStatus.CANCELLED.value else "RIDE_UPDATED"
    ws_manager.broadcast_sync(ride.id, {"event": event_name, "ride_id": ride.id, "status": status_val})
    ws_manager.broadcast_sync(None, {"event": event_name, "ride_id": ride.id, "status": status_val})

    return serialize_ride_detail(ride)


@router.post("/{ride_id}/sos", response_model=RideDetailResponse)
def trigger_emergency_sos(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Trigger emergency SOS for an active Peshawar ride."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    ride.is_emergency = True
    db.commit()
    db.refresh(ride)

    event_payload = {
        "event": "EMERGENCY_TRIGGERED",
        "ride_id": ride.id,
        "is_emergency": True,
        "status": ride.status.value if hasattr(ride.status, "value") else str(ride.status),
        "message": f"Emergency SOS triggered in Peshawar for ride #{ride.id}",
    }
    ws_manager.broadcast_sync(ride.id, event_payload)
    ws_manager.broadcast_sync(None, event_payload)

    return serialize_ride_detail(ride)
