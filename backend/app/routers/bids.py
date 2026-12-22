from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user, mask_phone_number, require_roles
from app.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.models.bid import Bid, BidStatus
from app.schemas.bid import BidCreate, BidCreateRequest, BidResponse
from app.schemas.ride import RideDetailResponse
from app.schemas.serializers import serialize_bid, serialize_ride_detail
from app.websocket import ws_manager

router = APIRouter(tags=["Bids"])


def _role_str(user: User) -> str:
    return user.role.value if hasattr(user.role, "value") else str(user.role)


@router.post(
    "/rides/{ride_id}/bids",
    response_model=BidResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Driver submits a counter-offer/bid for a ride",
)
def create_bid_for_ride(
    ride_id: int,
    bid_in: BidCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DRIVER, UserRole.ADMIN)),
):
    """
    Driver sends a bid or counter-offer for a specific ride request.
    Enforces KYC verification, Women Safe Mode guard, and masks driver phone pre-acceptance.
    """
    if _role_str(current_user) == UserRole.DRIVER.value:
        driver = current_user
    else:
        driver = db.query(User).filter(User.id == bid_in.driver_id).first()
        if not driver:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Driver with id {bid_in.driver_id} not found.",
            )

    if _role_str(driver) != UserRole.DRIVER.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User {driver.name} is not registered as a driver.",
        )

    if not driver.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Suspended driver accounts cannot submit bids.",
        )

    if not driver.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your KYC verification is pending Admin approval before you can bid on rides.",
        )

    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    passenger = ride.passenger or db.query(User).filter(User.id == ride.passenger_id).first()
    passenger_gender = (passenger.gender or "").lower() if passenger else ""
    driver_gender = (driver.gender or "").lower()

    # Strict Female-to-Female & WSM Bidding Guards
    if driver_gender == "female" and passenger_gender != "female":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Female drivers can only bid on rides requested by female passengers.",
        )

    if ride.women_safe_mode:
        if driver_gender != "female" or not driver.is_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Women Safe Mode: Only verified female drivers can bid on this trip.",
            )

    if ride.status not in [RideStatus.REQUESTED, RideStatus.BIDDING]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ride is currently in '{ride.status}' status and cannot accept new bids.",
        )

    if ride.status == RideStatus.REQUESTED:
        ride.status = RideStatus.BIDDING

    # Upsert per (ride_id, driver_id): update existing bid fare & timestamp instead of creating duplicates
    existing_bid = (
        db.query(Bid)
        .filter(Bid.ride_id == ride_id, Bid.driver_id == driver.id)
        .order_by(Bid.id.desc())
        .first()
    )

    if existing_bid:
        # Remove any stray older duplicate rows for this (ride_id, driver_id)
        db.query(Bid).filter(
            Bid.ride_id == ride_id,
            Bid.driver_id == driver.id,
            Bid.id != existing_bid.id,
        ).delete(synchronize_session=False)
        existing_bid.proposed_fare = bid_in.proposed_fare
        existing_bid.status = BidStatus.PENDING
        existing_bid.created_at = datetime.now(timezone.utc)
        db_bid = existing_bid
    else:
        db_bid = Bid(
            ride_id=ride_id,
            driver_id=driver.id,
            proposed_fare=bid_in.proposed_fare,
            status=BidStatus.PENDING,
        )
        db.add(db_bid)

    db.commit()
    db.refresh(db_bid)

    # Broadcast new bid with MASKED driver phone pre-acceptance
    ws_manager.broadcast_sync(
        ride_id,
        {
            "event": "NEW_BID",
            "ride_id": ride_id,
            "bid": {
                "id": db_bid.id,
                "ride_id": db_bid.ride_id,
                "driver_id": db_bid.driver_id,
                "proposed_fare": db_bid.proposed_fare,
                "status": BidStatus.PENDING.value,
                "created_at": db_bid.created_at.isoformat() if db_bid.created_at else None,
                "driver": {
                    "id": driver.id,
                    "name": driver.name,
                    "phone_number": mask_phone_number(driver.phone_number),
                    "role": UserRole.DRIVER.value,
                    "gender": driver.gender,
                    "vehicle_type": driver.vehicle_type,
                    "plate_number": driver.plate_number,
                    "is_verified": driver.is_verified,
                    "rating": driver.rating,
                },
            },
            "ride_status": ride.status.value if hasattr(ride.status, "value") else str(ride.status),
        },
    )
    ws_manager.broadcast_sync(
        None,
        {
            "event": "RIDE_UPDATED",
            "ride_id": ride_id,
            "status": ride.status.value if hasattr(ride.status, "value") else str(ride.status),
        },
    )

    return serialize_bid(db_bid, reveal_phone=False)


@router.get(
    "/rides/{ride_id}/bids",
    response_model=List[BidResponse],
    summary="Passenger views all driver bids received for this ride",
)
def get_bids_for_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Retrieve all driver bids for a ride (driver phone numbers masked pre-acceptance)."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {ride_id} not found.",
        )

    bids = (
        db.query(Bid)
        .filter(Bid.ride_id == ride_id)
        .order_by(Bid.created_at.desc(), Bid.id.desc())
        .all()
    )
    # Guarantee at most one (latest) bid per driver_id
    latest_by_driver = {}
    for b in bids:
        if b.driver_id not in latest_by_driver:
            latest_by_driver[b.driver_id] = b
    deduped_bids = list(latest_by_driver.values())

    reveal = ride.status in [RideStatus.ACCEPTED, RideStatus.ONGOING]
    return [serialize_bid(b, reveal_phone=reveal) for b in deduped_bids]


@router.post(
    "/bids/{bid_id}/accept",
    response_model=RideDetailResponse,
    summary="Passenger accepts a specific bid",
)
def accept_bid(
    bid_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.PASSENGER, UserRole.ADMIN)),
):
    """
    Passenger accepts a driver's bid.
    Reveals matched passenger & driver contact numbers ONLY upon acceptance.
    """
    bid = db.query(Bid).filter(Bid.id == bid_id).first()
    if not bid:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Bid with id {bid_id} not found.",
        )

    ride = db.query(Ride).filter(Ride.id == bid.ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with id {bid.ride_id} not found.",
        )

    if _role_str(current_user) == UserRole.PASSENGER.value and ride.passenger_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the passenger who requested this ride can accept a bid.",
        )

    if ride.status not in [RideStatus.REQUESTED, RideStatus.BIDDING]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ride has already been '{ride.status}' and cannot accept bids.",
        )

    # Double-check strict gender compatibility before confirming any bid
    passenger = ride.passenger or db.query(User).filter(User.id == ride.passenger_id).first()
    driver = bid.driver or db.query(User).filter(User.id == bid.driver_id).first()
    passenger_gender = (passenger.gender or "").lower() if passenger else ""
    driver_gender = (driver.gender or "").lower() if driver else ""

    if driver_gender == "female" and passenger_gender != "female":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Gender safety policy: Male passengers cannot accept a female driver.",
        )

    if ride.women_safe_mode and (driver_gender != "female" or not (driver and driver.is_verified)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Women Safe Mode: Only a verified female driver can be accepted for this ride.",
        )

    bid.status = BidStatus.ACCEPTED
    db.query(Bid).filter(Bid.ride_id == ride.id, Bid.id != bid.id).update(
        {"status": BidStatus.REJECTED}
    )

    ride.status = RideStatus.ACCEPTED
    ride.driver_id = bid.driver_id
    ride.final_fare = bid.proposed_fare

    db.commit()
    db.refresh(ride)

    # Phone numbers are revealed ONLY upon bid acceptance to the matched parties
    ride_payload = {
        "id": ride.id,
        "passenger_id": ride.passenger_id,
        "driver_id": ride.driver_id,
        "pickup_location": ride.pickup_location,
        "dropoff_location": ride.dropoff_location,
        "initial_offer": ride.initial_offer,
        "final_fare": ride.final_fare,
        "status": "ACCEPTED",
        "pin_code": ride.pin_code,
        "women_safe_mode": ride.women_safe_mode,
        "service_type": ride.service_type,
        "parcel_details": ride.parcel_details,
        "passenger": {
            "id": ride.passenger.id,
            "name": ride.passenger.name,
            "phone_number": ride.passenger.phone_number,
        }
        if ride.passenger
        else None,
        "driver": {
            "id": bid.driver.id,
            "name": bid.driver.name,
            "phone_number": bid.driver.phone_number,
            "vehicle_type": bid.driver.vehicle_type,
            "plate_number": bid.driver.plate_number,
            "rating": bid.driver.rating,
        }
        if bid.driver
        else None,
    }

    event_payload = {
        "event": "BID_ACCEPTED",
        "ride_id": ride.id,
        "bid_id": bid.id,
        "driver_id": bid.driver_id,
        "fare": bid.proposed_fare,
        "final_fare": ride.final_fare,
        "status": "ACCEPTED",
        "ride": ride_payload,
        "driver": ride_payload["driver"],
    }

    ws_manager.broadcast_sync(ride.id, event_payload)
    ws_manager.broadcast_sync(None, event_payload)
    ws_manager.broadcast_sync(
        None,
        {
            "event": "RIDE_UPDATED",
            "ride_id": ride.id,
            "status": "ACCEPTED",
            "driver_id": bid.driver_id,
        },
    )

    return serialize_ride_detail(ride, reveal_phones=True)


# Singular alias /rides/{ride_id}/bid -> same strict enforcement
@router.post(
    "/rides/{ride_id}/bid",
    response_model=BidResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Driver submits a bid (singular alias)",
)
def create_bid_singular_alias(
    ride_id: int,
    bid_in: BidCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DRIVER, UserRole.ADMIN)),
):
    return create_bid_for_ride(ride_id=ride_id, bid_in=bid_in, db=db, current_user=current_user)


@router.post(
    "/bids/",
    response_model=BidResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a bid with ride_id in body (alias)",
)
def create_bid_legacy(
    bid_in: BidCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DRIVER, UserRole.ADMIN)),
):
    req = BidCreateRequest(driver_id=bid_in.driver_id, proposed_fare=bid_in.proposed_fare)
    return create_bid_for_ride(ride_id=bid_in.ride_id, bid_in=req, db=db, current_user=current_user)


@router.get(
    "/bids/ride/{ride_id}",
    response_model=List[BidResponse],
    summary="Get bids for ride by path (alias)",
)
def get_bids_for_ride_legacy(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_bids_for_ride(ride_id=ride_id, db=db, _=current_user)
