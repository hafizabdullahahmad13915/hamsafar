from typing import Optional

from app.core.security import mask_phone_number
from app.models.bid import Bid
from app.models.ride import Ride, RideStatus
from app.models.user import User
from app.schemas.admin import DriverKYCResponse
from app.schemas.bid import BidResponse
from app.schemas.ride import RideDetailResponse
from app.schemas.user import UserResponse


def serialize_user(user: Optional[User], mask_phone: bool = True) -> Optional[UserResponse]:
    if user is None:
        return None
    phone = mask_phone_number(user.phone_number) if mask_phone else user.phone_number
    return UserResponse(
        id=user.id,
        name=user.name,
        phone_number=phone,
        email=user.email,
        role=user.role,
        gender=user.gender,
        vehicle_type=user.vehicle_type,
        plate_number=user.plate_number,
        is_verified=user.is_verified,
        rating=user.rating,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def serialize_driver_kyc(driver: User, mask_phone: bool = True) -> DriverKYCResponse:
    phone = mask_phone_number(driver.phone_number) if mask_phone else driver.phone_number
    return DriverKYCResponse(
        id=driver.id,
        name=driver.name,
        phone_number=phone,
        email=driver.email,
        role=driver.role,
        gender=driver.gender,
        vehicle_type=driver.vehicle_type,
        plate_number=driver.plate_number,
        is_verified=driver.is_verified,
        rating=driver.rating,
        is_active=driver.is_active,
        created_at=driver.created_at,
    )


def serialize_bid(bid: Bid, reveal_phone: bool = False) -> BidResponse:
    return BidResponse(
        id=bid.id,
        ride_id=bid.ride_id,
        driver_id=bid.driver_id,
        proposed_fare=bid.proposed_fare,
        status=bid.status,
        created_at=bid.created_at,
        driver=serialize_user(bid.driver, mask_phone=not reveal_phone),
    )


def serialize_ride_detail(ride: Ride, reveal_phones: Optional[bool] = None) -> RideDetailResponse:
    """
    Serialize a ride with privacy-aware phone masking:
    - Pre-acceptance (REQUESTED / BIDDING): phone numbers are ALWAYS masked.
    - Post-acceptance (ACCEPTED / ONGOING) or explicit SOS override: phone numbers may be revealed.
    """
    status_val = ride.status.value if hasattr(ride.status, "value") else str(ride.status)
    if reveal_phones is None:
        reveal_phones = status_val in (RideStatus.ACCEPTED.value, RideStatus.ONGOING.value)

    # Deduplicate bids by driver_id, keeping only the latest bid per driver
    sorted_bids = sorted(
        (ride.bids or []),
        key=lambda b: (b.created_at.timestamp() if b.created_at else 0, b.id or 0),
        reverse=True,
    )
    latest_by_driver = {}
    for b in sorted_bids:
        if b.driver_id not in latest_by_driver:
            latest_by_driver[b.driver_id] = b
    deduped_bids = list(latest_by_driver.values())

    return RideDetailResponse(
        id=ride.id,
        passenger_id=ride.passenger_id,
        driver_id=ride.driver_id,
        pickup_location=ride.pickup_location,
        dropoff_location=ride.dropoff_location,
        initial_offer=ride.initial_offer,
        final_fare=ride.final_fare,
        status=ride.status,
        pin_code=ride.pin_code,
        women_safe_mode=ride.women_safe_mode,
        is_emergency=ride.is_emergency,
        service_type=ride.service_type or "ride",
        parcel_details=ride.parcel_details,
        created_at=ride.created_at,
        passenger=serialize_user(ride.passenger, mask_phone=not reveal_phones),
        driver=serialize_user(ride.driver, mask_phone=not reveal_phones),
        bids=[serialize_bid(b, reveal_phone=reveal_phones) for b in deduped_bids],
    )
