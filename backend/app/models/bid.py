import enum
from sqlalchemy import Column, Integer, Float, DateTime, Enum, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.database import Base


class BidStatus(str, enum.Enum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class Bid(Base):
    __tablename__ = "bids"
    __table_args__ = (
        UniqueConstraint("ride_id", "driver_id", name="uq_bids_ride_driver"),
    )

    id = Column(Integer, primary_key=True, index=True)
    ride_id = Column(Integer, ForeignKey("rides.id"), nullable=False, index=True)
    driver_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    proposed_fare = Column(Float, nullable=False)
    status = Column(
        Enum(BidStatus, name="bid_status_enum", native_enum=False),
        default=BidStatus.PENDING,
        nullable=False,
        index=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    ride = relationship("Ride", back_populates="bids")
    driver = relationship("User", back_populates="bids")

    def __repr__(self) -> str:
        return f"<Bid id={self.id} ride_id={self.ride_id} driver_id={self.driver_id} fare={self.proposed_fare}>"
