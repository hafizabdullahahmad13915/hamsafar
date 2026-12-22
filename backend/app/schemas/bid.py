from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.bid import BidStatus
from app.schemas.user import UserResponse


class BidBase(BaseModel):
    proposed_fare: float = Field(..., gt=0, description="Driver's proposed fare offer in PKR")


class BidCreate(BidBase):
    ride_id: int = Field(..., description="ID of the ride being bid on")
    driver_id: int = Field(..., description="ID of the bidding driver")


class BidCreateRequest(BidBase):
    driver_id: int = Field(..., description="ID of the bidding driver")
    ride_id: Optional[int] = Field(None, description="Optional ride ID matching URL path")


class BidUpdateStatus(BaseModel):
    status: BidStatus


class BidResponse(BidBase):
    id: int
    ride_id: int
    driver_id: int
    status: BidStatus
    created_at: datetime
    driver: Optional[UserResponse] = None

    model_config = ConfigDict(from_attributes=True)
