from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.user import UserRole


class UserBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100, description="Full name of user")
    phone_number: str = Field(..., min_length=7, max_length=25, description="Phone number (masked in public/pre-acceptance lists)")
    email: Optional[str] = Field(default=None, max_length=120, description="Email address")
    role: UserRole = Field(default=UserRole.PASSENGER, description="User role: passenger, driver, or admin")
    gender: str = Field(default="male", description="User gender e.g. female, male")
    vehicle_type: Optional[str] = Field(default="Mini Car (Suzuki Alto)", description="Vehicle type")
    plate_number: Optional[str] = Field(default=None, description="KP / Peshawar license plate number")
    is_verified: bool = Field(default=False, description="KYC verification status")


class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    phone_number: str = Field(..., min_length=10, max_length=20)
    email: Optional[str] = Field(default=None, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: UserRole = Field(default=UserRole.PASSENGER)
    gender: str = Field(default="male")
    vehicle_type: Optional[str] = Field(default="Mini Car (Suzuki Alto)")
    plate_number: Optional[str] = Field(default=None)


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, description="Phone number or email address")
    password: str = Field(..., min_length=4, description="Account password")


class UserUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone_number: Optional[str] = Field(None, min_length=10, max_length=20)
    email: Optional[str] = Field(None, max_length=120)
    role: Optional[UserRole] = None
    gender: Optional[str] = None
    vehicle_type: Optional[str] = None
    plate_number: Optional[str] = None
    is_verified: Optional[bool] = None
    is_active: Optional[bool] = None


class UserResponse(UserBase):
    id: int
    rating: float
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
