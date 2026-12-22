from sqlalchemy.orm import Session
from app.core.security import hash_password
from app.database import SessionLocal, engine, Base
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.models.bid import Bid, BidStatus


def seed_demo_users(db: Session = None):
    """
    Idempotently seeds Peshawar demo users (Admin, Passengers, 4 Verified Drivers,
    1 Pending KYC Driver, 1 Suspended Driver) and clean Peshawar rides if empty.
    """
    should_close = False
    if db is None:
        db = SessionLocal()
        should_close = True

    try:
        def upsert_user(
            *,
            name: str,
            phone: str,
            email: str,
            password: str,
            role: UserRole,
            gender: str,
            vehicle_type: str | None,
            plate_number: str | None,
            is_verified: bool,
            is_active: bool,
            rating: float,
            force_status: bool = False,
        ) -> User:
            user = db.query(User).filter(User.phone_number == phone).first()
            if not user:
                user = User(
                    name=name,
                    phone_number=phone,
                    email=email,
                    password_hash=hash_password(password),
                    role=role,
                    gender=gender,
                    vehicle_type=vehicle_type,
                    plate_number=plate_number,
                    is_verified=is_verified,
                    is_active=is_active,
                    rating=rating,
                )
                db.add(user)
                db.flush()
            else:
                user.name = name
                user.email = email
                if not user.password_hash:
                    user.password_hash = hash_password(password)
                user.role = role
                user.gender = gender
                user.vehicle_type = vehicle_type
                user.plate_number = plate_number
                if force_status:
                    user.is_verified = is_verified
                    user.is_active = is_active
            return user

        # 1. Passengers (Peshawar)
        abdullah = upsert_user(
            name="Abdullah",
            phone="03001234567",
            email="abdullah@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="male",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.95,
            force_status=True,
        )

        sana = upsert_user(
            name="Sana",
            phone="03002233445",
            email="sana@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="female",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.98,
            force_status=True,
        )

        fatima = upsert_user(
            name="Fatima Noor",
            phone="03005544332",
            email="fatima@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="female",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.96,
            force_status=True,
        )

        hamid = upsert_user(
            name="Hamid Khan",
            phone="03006677889",
            email="hamid@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="male",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.90,
            force_status=True,
        )

        # 2. Admin Operations Lead (Peshawar HQ)
        upsert_user(
            name="Hamza Afridi",
            phone="03000000001",
            email="admin@humsafar.pk",
            password="admin123",
            role=UserRole.ADMIN,
            gender="male",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=5.0,
            force_status=True,
        )

        # 3. Four Verified / Approved Drivers (including Khan & Ayesha)
        khan = upsert_user(
            name="Khan Driver",
            phone="03007654321",
            email="khan@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="AC Sedan (Honda City)",
            plate_number="P-1234",
            is_verified=True,
            is_active=True,
            rating=4.90,
        )

        ayesha = upsert_user(
            name="Ayesha Driver",
            phone="03009876543",
            email="ayesha@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="female",
            vehicle_type="Mini Car (Suzuki Alto)",
            plate_number="KPR-903",
            is_verified=True,
            is_active=True,
            rating=4.95,
        )

        usman = upsert_user(
            name="Usman Ali",
            phone="03004455667",
            email="usman@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="AC Sedan (Toyota Yaris)",
            plate_number="PRJ-412",
            is_verified=True,
            is_active=True,
            rating=4.88,
        )

        upsert_user(
            name="Zainab Bibi",
            phone="03005566778",
            email="zainab@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="female",
            vehicle_type="Mini Car (Suzuki Wagon R)",
            plate_number="KPR-718",
            is_verified=True,
            is_active=True,
            rating=4.92,
        )

        # 4. One Pending KYC Driver (for live approval demo)
        upsert_user(
            name="Tariq Mehmood",
            phone="03001122334",
            email="tariq@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="Bike (Honda 125)",
            plate_number="PSH-552",
            is_verified=False,
            is_active=True,
            rating=4.80,
        )

        # 5. One Suspended Driver
        upsert_user(
            name="Bilal Raza",
            phone="03003344556",
            email="bilal@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="EV (MG ZS)",
            plate_number="KPR-209",
            is_verified=False,
            is_active=False,
            rating=4.75,
        )

        # 6. Clean Peshawar Seed Rides (only if rides table is empty)
        if db.query(Ride).count() == 0:
            clean_rides = [
                # Completed standard ride (Abdullah [male] + Khan Driver [male])
                Ride(
                    passenger_id=abdullah.id,
                    driver_id=khan.id,
                    pickup_location="Hayatabad Phase 3, Peshawar",
                    dropoff_location="University Road, Peshawar",
                    initial_offer=450.0,
                    final_fare=450.0,
                    status=RideStatus.COMPLETED,
                    pin_code="4821",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                ),
                # Completed Female-to-Female Local Delivery / Parcel (Sana [female] + Ayesha Driver [female])
                Ride(
                    passenger_id=sana.id,
                    driver_id=ayesha.id,
                    pickup_location="Saddar Bazaar, Peshawar",
                    dropoff_location="City University / Dalazak Road, Peshawar",
                    initial_offer=350.0,
                    final_fare=350.0,
                    status=RideStatus.COMPLETED,
                    pin_code="6194",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="parcel",
                    parcel_details="FYP Project Documents & Lab Kit",
                ),
                # 1 Clean Active SOS Demo Ride (Fatima + Usman, Ongoing on University Road)
                Ride(
                    passenger_id=fatima.id,
                    driver_id=usman.id,
                    pickup_location="University Road, Peshawar",
                    dropoff_location="Hayatabad Phase 3, Peshawar",
                    initial_offer=420.0,
                    final_fare=420.0,
                    status=RideStatus.ONGOING,
                    pin_code="7391",
                    women_safe_mode=False,
                    is_emergency=True,
                    service_type="ride",
                ),
                # Open Standard Ride by Male Passenger (Hamid Khan) -> visible to Khan ONLY; hidden from Ayesha
                Ride(
                    passenger_id=hamid.id,
                    driver_id=None,
                    pickup_location="Board Bazar, Peshawar",
                    dropoff_location="Saddar Bazaar, Peshawar",
                    initial_offer=320.0,
                    final_fare=None,
                    status=RideStatus.REQUESTED,
                    pin_code="5042",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                ),
                # Open WSM Ride by Female Passenger (Fatima Noor) -> visible to Ayesha ONLY; hidden from Khan
                Ride(
                    passenger_id=fatima.id,
                    driver_id=None,
                    pickup_location="City University / Dalazak Road, Peshawar",
                    dropoff_location="Hayatabad Phase 3, Peshawar",
                    initial_offer=480.0,
                    final_fare=None,
                    status=RideStatus.REQUESTED,
                    pin_code="8293",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                ),
            ]
            db.add_all(clean_rides)

        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        if should_close:
            db.close()


def reset_and_seed_clean_db():
    """Drop all tables, recreate schema, and seed clean Peshawar data."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    seed_demo_users()


if __name__ == "__main__":
    reset_and_seed_clean_db()
    print("Clean Peshawar database reset & seeding completed successfully.")
