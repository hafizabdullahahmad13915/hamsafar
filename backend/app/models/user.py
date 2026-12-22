import enum
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Enum
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.database import Base


class UserRole(str, enum.Enum):
    PASSENGER = "passenger"
    DRIVER = "driver"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    phone_number = Column(String(20), unique=True, index=True, nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=True)
    password_hash = Column(String(255), nullable=True)
    role = Column(
        Enum(UserRole, name="user_role_enum", native_enum=False),
        default=UserRole.PASSENGER,
        nullable=False,
    )
    gender = Column(String(20), default="male", nullable=False)
    vehicle_type = Column(String(80), default="Mini Car (Suzuki Alto)", nullable=True)
    plate_number = Column(String(30), nullable=True)
    is_verified = Column(Boolean, default=False, nullable=False)
    rating = Column(Float, default=5.0, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    rides_as_passenger = relationship(
        "Ride",
        foreign_keys="Ride.passenger_id",
        back_populates="passenger",
        cascade="all, delete-orphan",
    )
    rides_as_driver = relationship(
        "Ride",
        foreign_keys="Ride.driver_id",
        back_populates="driver",
    )
    bids = relationship(
        "Bid",
        back_populates="driver",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"<User id={self.id} name='{self.name}' role='{self.role}'>"
