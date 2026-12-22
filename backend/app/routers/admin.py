from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import require_roles
from app.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.schemas.admin import (
    AdminPassengerResponse,
    AdminStatsResponse,
    DriverKYCResponse,
    DriverVerifyPayload,
    EmergencyRideResponse,
)
from app.schemas.ride import RideDetailResponse
from app.schemas.serializers import serialize_driver_kyc, serialize_ride_detail
from app.websocket import ws_manager

router = APIRouter(
    prefix="/admin",
    tags=["Admin Operations & KYC"],
    dependencies=[Depends(require_roles(UserRole.ADMIN))],
)


@router.get("/stats", response_model=AdminStatsResponse)
def get_admin_stats(db: Session = Depends(get_db)):
    """
    Aggregate consistent live platform statistics for HumSafar Peshawar Operations:
    - Pending KYC strictly counts active unverified drivers (matches table filter 100%)
    - Verified Drivers strictly counts active verified drivers
    - Suspended Drivers strictly counts inactive drivers
    - Platform commission strictly uses settings.PLATFORM_COMMISSION_RATE (10%)
    - Active emergencies strictly reflects rides with is_emergency == True
    """
    total_rides = db.query(Ride).count()

    verified_drivers = (
        db.query(User)
        .filter(User.role == UserRole.DRIVER, User.is_verified == True, User.is_active == True)
        .count()
    )
    pending_kyc = (
        db.query(User)
        .filter(User.role == UserRole.DRIVER, User.is_verified == False, User.is_active == True)
        .count()
    )
    suspended_drivers = (
        db.query(User)
        .filter(User.role == UserRole.DRIVER, User.is_active == False)
        .count()
    )
    active_drivers = verified_drivers  # Dispatch-ready active verified fleet

    completed_rides_query = db.query(Ride).filter(Ride.status == RideStatus.COMPLETED)
    completed_rides = completed_rides_query.count()

    completed_rides_list = completed_rides_query.all()
    total_revenue = sum(
        (r.final_fare if r.final_fare is not None else r.initial_offer)
        for r in completed_rides_list
    )

    commission_rate = float(settings.PLATFORM_COMMISSION_RATE)
    platform_commission = round(float(total_revenue) * commission_rate, 2)

    active_emergencies = db.query(Ride).filter(Ride.is_emergency == True).count()
    ongoing_rides = db.query(Ride).filter(Ride.status == RideStatus.ONGOING).count()
    active_rides = (
        db.query(Ride)
        .filter(Ride.status.in_([RideStatus.ACCEPTED, RideStatus.ONGOING]))
        .count()
    )
    requested_rides = (
        db.query(Ride)
        .filter(Ride.status.in_([RideStatus.REQUESTED, RideStatus.BIDDING]))
        .count()
    )

    return AdminStatsResponse(
        total_rides=total_rides,
        active_drivers=active_drivers,
        verified_drivers=verified_drivers,
        pending_kyc_drivers=pending_kyc,
        suspended_drivers=suspended_drivers,
        completed_rides=completed_rides,
        active_rides=active_rides,
        ongoing_rides=ongoing_rides,
        requested_rides=requested_rides,
        total_revenue=float(total_revenue),
        platform_commission=platform_commission,
        commission_rate=commission_rate,
        active_emergencies=active_emergencies,
    )


@router.get("/drivers", response_model=List[DriverKYCResponse])
def get_all_drivers(
    status_filter: Optional[str] = Query(None, description="Filter: all, pending, verified, suspended"),
    db: Session = Depends(get_db),
):
    """
    List all drivers with KYC status, gender, vehicle details, and MASKED phone numbers
    for privacy compliance in the standard driver list table.
    """
    query = db.query(User).filter(User.role == UserRole.DRIVER)

    if status_filter == "pending":
        query = query.filter(User.is_verified == False, User.is_active == True)
    elif status_filter == "verified":
        query = query.filter(User.is_verified == True, User.is_active == True)
    elif status_filter == "suspended":
        query = query.filter(User.is_active == False)

    drivers = query.order_by(User.id.asc()).all()
    return [serialize_driver_kyc(d, mask_phone=True) for d in drivers]


@router.get("/rides", response_model=List[RideDetailResponse])
def get_admin_rides(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List platform rides for Admin monitoring (phones masked unless active SOS emergency)."""
    rides = db.query(Ride).order_by(Ride.created_at.desc()).limit(limit).all()
    return [serialize_ride_detail(r, reveal_phones=bool(r.is_emergency)) for r in rides]


@router.get("/passengers", response_model=List[AdminPassengerResponse])
def get_admin_passengers(db: Session = Depends(get_db)):
    """List registered Peshawar passengers with masked phones and live ride counts."""
    from app.core.security import mask_phone_number

    passengers = (
        db.query(User)
        .filter(User.role == UserRole.PASSENGER)
        .order_by(User.id.asc())
        .all()
    )
    results: List[AdminPassengerResponse] = []
    for p in passengers:
        total = db.query(Ride).filter(Ride.passenger_id == p.id).count()
        completed = (
            db.query(Ride)
            .filter(Ride.passenger_id == p.id, Ride.status == RideStatus.COMPLETED)
            .count()
        )
        results.append(
            AdminPassengerResponse(
                id=p.id,
                name=p.name,
                phone_number=mask_phone_number(p.phone_number),
                email=p.email,
                role=p.role,
                gender=p.gender,
                vehicle_type=p.vehicle_type,
                plate_number=p.plate_number,
                is_verified=p.is_verified,
                rating=p.rating,
                is_active=p.is_active,
                created_at=p.created_at,
                total_rides=total,
                completed_rides=completed,
            )
        )
    return results


@router.get("/emergencies", response_model=List[EmergencyRideResponse])
def get_active_emergencies(db: Session = Depends(get_db)):
    """
    Authorized Admin SOS View:
    Returns all active emergency SOS rides with UNMASKED passenger & driver contact numbers
    and Peshawar GPS metadata so Safety Operations can immediately coordinate with Police 15 / Rescue 1122.
    """
    emergency_rides = (
        db.query(Ride)
        .filter(Ride.is_emergency == True)
        .order_by(Ride.created_at.desc())
        .all()
    )

    results: List[EmergencyRideResponse] = []
    for r in emergency_rides:
        results.append(
            EmergencyRideResponse(
                id=r.id,
                status=r.status.value if hasattr(r.status, "value") else str(r.status),
                pickup_location=r.pickup_location,
                dropoff_location=r.dropoff_location,
                service_type=r.service_type or "ride",
                women_safe_mode=r.women_safe_mode,
                is_emergency=r.is_emergency,
                gps_coordinates="34.0151° N, 71.5249° E",
                passenger_name=r.passenger.name if r.passenger else f"Passenger #{r.passenger_id}",
                passenger_phone=r.passenger.phone_number if r.passenger else "N/A",
                driver_name=r.driver.name if r.driver else "Unassigned",
                driver_phone=r.driver.phone_number if r.driver else None,
                driver_vehicle=r.driver.vehicle_type if r.driver else None,
                driver_plate=r.driver.plate_number if r.driver else None,
                fare=float(r.final_fare if r.final_fare is not None else r.initial_offer),
                created_at=r.created_at,
            )
        )
    return results


@router.post("/rides/{ride_id}/resolve-sos")
def resolve_emergency_sos(ride_id: int, db: Session = Depends(get_db)):
    """Mark an active emergency SOS incident as investigated & resolved in the database."""
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ride with ID {ride_id} not found",
        )

    ride.is_emergency = False
    db.commit()
    db.refresh(ride)

    try:
        ws_manager.broadcast_sync(
            ride.id,
            {"event": "EMERGENCY_RESOLVED", "ride_id": ride.id, "is_emergency": False},
        )
        ws_manager.broadcast_sync(
            None,
            {"event": "EMERGENCY_RESOLVED", "ride_id": ride.id, "is_emergency": False},
        )
    except Exception as e:
        print(f"WS notification warning: {e}")

    return {"status": "resolved", "ride_id": ride.id, "is_emergency": False}


@router.patch("/drivers/{driver_id}/verify", response_model=DriverKYCResponse)
def verify_driver_kyc(
    driver_id: int,
    payload: Optional[DriverVerifyPayload] = None,
    is_verified: Optional[bool] = Query(None, description="Verification status query override"),
    db: Session = Depends(get_db),
):
    """Approve/verify or revoke a driver's KYC credentials."""
    driver = (
        db.query(User)
        .filter(User.id == driver_id, User.role == UserRole.DRIVER)
        .first()
    )
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver with ID {driver_id} not found",
        )

    if payload is not None:
        target_status = payload.is_verified
        if payload.is_active is not None:
            driver.is_active = payload.is_active
    elif is_verified is not None:
        target_status = is_verified
    else:
        target_status = True

    driver.is_verified = target_status
    if target_status:
        driver.is_active = True
    elif payload and payload.is_active is False:
        driver.is_active = False

    db.commit()
    db.refresh(driver)

    try:
        ws_manager.broadcast_sync(
            None,
            {
                "event": "DRIVER_KYC_UPDATED",
                "driver_id": driver.id,
                "driver_name": driver.name,
                "is_verified": driver.is_verified,
                "is_active": driver.is_active,
            },
        )
    except Exception as e:
        print(f"WS notification warning: {e}")

    return serialize_driver_kyc(driver, mask_phone=True)


@router.patch("/drivers/{driver_id}/suspend", response_model=DriverKYCResponse)
def suspend_driver(driver_id: int, db: Session = Depends(get_db)):
    """Suspend a driver account, setting is_verified = False and is_active = False."""
    driver = (
        db.query(User)
        .filter(User.id == driver_id, User.role == UserRole.DRIVER)
        .first()
    )
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver with ID {driver_id} not found",
        )

    driver.is_verified = False
    driver.is_active = False
    db.commit()
    db.refresh(driver)

    try:
        ws_manager.broadcast_sync(
            None,
            {
                "event": "DRIVER_KYC_UPDATED",
                "driver_id": driver.id,
                "driver_name": driver.name,
                "is_verified": driver.is_verified,
                "is_active": driver.is_active,
            },
        )
    except Exception as e:
        print(f"WS notification warning: {e}")

    return serialize_driver_kyc(driver, mask_phone=True)
