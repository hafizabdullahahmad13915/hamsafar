from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field
from app.models.ride import RideStatus
from app.schemas.user import UserResponse
from app.schemas.bid import BidResponse


class RideBase(BaseModel):
    pickup_location: str = Field(..., min_length=2, max_length=255, description="Pickup address or Peshawar landmark")
    dropoff_location: str = Field(..., min_length=2, max_length=255, description="Destination address or Peshawar landmark")
    initial_offer: float = Field(..., gt=0, description="Initial passenger fare offer in PKR")
    women_safe_mode: bool = Field(default=False, description="Women Safe Mode enabled")
    is_emergency: bool = Field(default=False, description="Emergency SOS active")
    service_type: str = Field(default="ride", description="Service type: 'ride' or 'parcel'")
    parcel_details: Optional[str] = Field(default=None, max_length=255, description="Optional parcel delivery description")


class RideCreate(RideBase):
    passenger_id: Optional[int] = Field(None, description="ID of passenger requesting the ride (derived from JWT if omitted)")
    pin_code: Optional[str] = Field(None, min_length=4, max_length=4, description="Optional 4-digit ride start verification PIN")


class RideStartRequest(BaseModel):
    pin_code: str = Field(..., min_length=4, max_length=4, description="4-digit passenger verification PIN")


class RideUpdateStatus(BaseModel):
    status: RideStatus
    driver_id: Optional[int] = None
    final_fare: Optional[float] = Field(None, gt=0)
    women_safe_mode: Optional[bool] = None
    is_emergency: Optional[bool] = None


class RideResponse(RideBase):
    id: int
    passenger_id: int
    driver_id: Optional[int] = None
    final_fare: Optional[float] = None
    status: RideStatus
    pin_code: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RideDetailResponse(RideResponse):
    passenger: Optional[UserResponse] = None
    driver: Optional[UserResponse] = None
    bids: List[BidResponse] = []

    model_config = ConfigDict(from_attributes=True)
