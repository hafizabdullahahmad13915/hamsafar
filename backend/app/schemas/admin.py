from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field
from app.schemas.user import UserResponse


class AdminStatsResponse(BaseModel):
    total_rides: int = Field(..., description="Total rides created on the platform")
    active_drivers: int = Field(..., description="Count of active drivers")
    verified_drivers: int = Field(default=0, description="Count of verified & active drivers")
    pending_kyc_drivers: int = Field(default=0, description="Count of active drivers pending KYC")
    suspended_drivers: int = Field(default=0, description="Count of suspended drivers")
    completed_rides: int = Field(..., description="Count of completed trips")
    active_rides: int = Field(default=0, description="Currently accepted or ongoing rides")
    ongoing_rides: int = Field(default=0, description="Currently ongoing rides")
    requested_rides: int = Field(default=0, description="Rides in requested or bidding state")
    total_revenue: float = Field(..., description="Total gross ride value in PKR")
    platform_commission: float = Field(..., description="Platform commission ledger (10% cut in PKR)")
    commission_rate: float = Field(default=0.10, description="Platform commission rate (0.10 = 10%)")
    active_emergencies: int = Field(..., description="Count of active emergency/SOS alerts")


class DriverVerifyPayload(BaseModel):
    is_verified: bool = Field(default=True, description="Target verification status: True to verify/approve, False to revoke")
    is_active: Optional[bool] = Field(default=None, description="Account active status")


class DriverKYCResponse(UserResponse):
    vehicle_type: Optional[str] = Field(default="Mini Car (Suzuki Alto)", description="Assigned vehicle model/type")


class AdminPassengerResponse(UserResponse):
    total_rides: int = Field(default=0, description="Total rides booked by this passenger")
    completed_rides: int = Field(default=0, description="Completed rides for this passenger")


class EmergencyRideResponse(BaseModel):
    id: int
    status: str
    pickup_location: str
    dropoff_location: str
    service_type: str = "ride"
    women_safe_mode: bool = False
    is_emergency: bool = True
    gps_coordinates: str = "34.0151° N, 71.5249° E"
    passenger_name: str
    passenger_phone: str  # Unmasked ONLY inside authorized Admin SOS view
    driver_name: Optional[str] = None
    driver_phone: Optional[str] = None  # Unmasked ONLY inside authorized Admin SOS view
    driver_vehicle: Optional[str] = None
    driver_plate: Optional[str] = None
    fare: float
    created_at: datetime
