import enum
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Enum, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.database import Base


class RideStatus(str, enum.Enum):
    REQUESTED = "REQUESTED"
    BIDDING = "BIDDING"
    ACCEPTED = "ACCEPTED"
    ONGOING = "ONGOING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class Ride(Base):
    __tablename__ = "rides"

    id = Column(Integer, primary_key=True, index=True)
    passenger_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    driver_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    pickup_location = Column(String(255), nullable=False)
    dropoff_location = Column(String(255), nullable=False)
    initial_offer = Column(Float, nullable=False)
    final_fare = Column(Float, nullable=True)
    status = Column(
        Enum(RideStatus, name="ride_status_enum", native_enum=False),
        default=RideStatus.REQUESTED,
        nullable=False,
        index=True,
    )
    pin_code = Column(String(4), nullable=False)
    women_safe_mode = Column(Boolean, default=False, nullable=False)
    is_emergency = Column(Boolean, default=False, nullable=False)
    service_type = Column(String(20), default="ride", nullable=False)  # "ride" | "parcel"
    parcel_details = Column(String(255), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    passenger = relationship(
        "User",
        foreign_keys=[passenger_id],
        back_populates="rides_as_passenger",
    )
    driver = relationship(
        "User",
        foreign_keys=[driver_id],
        back_populates="rides_as_driver",
    )
    bids = relationship(
        "Bid",
        back_populates="ride",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"<Ride id={self.id} passenger_id={self.passenger_id} status='{self.status}'>"
