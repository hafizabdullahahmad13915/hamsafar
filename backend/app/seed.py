from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.core.security import hash_password
from app.database import SessionLocal, engine, Base
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus


def seed_demo_users(db: Session = None):
    """
    Idempotently seeds realistic Peshawar-based demo data for HumSafar FYP evaluation:
      - Preserves core demo login credentials (03001234567 Abdullah, 03002233445 Sana, admin@humsafar.pk)
      - 6 realistic Peshawar drivers (ONLY ONE female driver: Sana Gul for Women Safe Mode)
        with varied KP plates, Pakistani carrier prefixes (0301, 0312, 0315, 0333, 0334, 0345),
        and realistic KYC mix (4 Verified, 1 Pending KYC, 1 Suspended)
      - 18 realistic Peshawar rides across the last 7 days with varied fares (PKR 180–750)
    Safe to run on every server startup without duplicating records.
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
            if not user and email:
                user = db.query(User).filter(User.email == email).first()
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
                user.phone_number = phone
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

        # ------------------------------------------------------------------
        # 1. Core Demo Accounts (Existing login credentials kept untouched)
        # ------------------------------------------------------------------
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
            rating=4.94,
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
            rating=4.97,
            force_status=True,
        )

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

        # Additional realistic Peshawar passengers
        hina = upsert_user(
            name="Hina Durrani",
            phone="03319482715",
            email="hina.durrani@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="female",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.95,
            force_status=True,
        )

        bilal = upsert_user(
            name="Bilal Yousafzai",
            phone="03028741639",
            email="bilal.yousafzai@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="male",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.89,
            force_status=True,
        )

        ayesha_p = upsert_user(
            name="Ayesha Bangash",
            phone="03139054821",
            email="ayesha.bangash@humsafar.pk",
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

        salman = upsert_user(
            name="Salman Khalil",
            phone="03468129574",
            email="salman.khalil@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="male",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.84,
            force_status=True,
        )

        zoya = upsert_user(
            name="Zoya Mohmand",
            phone="03329647183",
            email="zoya.mohmand@humsafar.pk",
            password="pass123",
            role=UserRole.PASSENGER,
            gender="female",
            vehicle_type=None,
            plate_number=None,
            is_verified=True,
            is_active=True,
            rating=4.92,
            force_status=True,
        )

        # ------------------------------------------------------------------
        # 2. Realistic Peshawar Drivers (6 total; ONLY ONE female driver)
        #    4 Verified | 1 Pending KYC | 1 Suspended
        # ------------------------------------------------------------------
        kamran = upsert_user(
            name="Kamran Afridi",
            phone="03018924156",
            email="kamran.afridi@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="Mini Car (Suzuki Alto)",
            plate_number="PES-4821",
            is_verified=True,
            is_active=True,
            rating=4.91,
        )

        sana_gul = upsert_user(
            name="Sana Gul",
            phone="03339148275",
            email="sana.gul@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="female",
            vehicle_type="AC Car (Honda City)",
            plate_number="KHY-9104",
            is_verified=True,
            is_active=True,
            rating=4.96,
        )

        fawad = upsert_user(
            name="Fawad Khattak",
            phone="03125483920",
            email="fawad.khattak@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="Bike (Honda CG 125)",
            plate_number="PRV-2276",
            is_verified=True,
            is_active=True,
            rating=4.86,
        )

        usman = upsert_user(
            name="Usman Tariq",
            phone="03459207413",
            email="usman.tariq@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="EV/Hybrid (Toyota Aqua)",
            plate_number="PES-7340",
            is_verified=True,
            is_active=True,
            rating=4.93,
        )

        # Pending KYC Driver (for live Admin approval demo)
        upsert_user(
            name="Zubair Shinwari",
            phone="03159734618",
            email="zubair.shinwari@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="Mini Car (Suzuki Wagon R)",
            plate_number="KPR-6412",
            is_verified=False,
            is_active=True,
            rating=4.80,
        )

        # Suspended Driver
        upsert_user(
            name="Danish Orakzai",
            phone="03348619204",
            email="danish.orakzai@humsafar.pk",
            password="driver123",
            role=UserRole.DRIVER,
            gender="male",
            vehicle_type="Bike (Honda CD 70)",
            plate_number="PSH-3195",
            is_verified=False,
            is_active=False,
            rating=4.42,
        )

        # ------------------------------------------------------------------
        # 3. 18 Realistic Peshawar Rides over the Last 7 Days (Idempotent)
        #    Fares varied between PKR 180 and PKR 750
        # ------------------------------------------------------------------
        if db.query(Ride).count() == 0:
            now = datetime.now(timezone.utc)
            seeded_rides = [
                # 14 Completed trips across all 5 Peshawar corridors (Gross = PKR 6,350 | 10% Commission = PKR 635)
                Ride(
                    passenger_id=abdullah.id,
                    driver_id=kamran.id,
                    pickup_location="Hayatabad Phase 3, Peshawar",
                    dropoff_location="Deans Trade Center, University Road, Peshawar",
                    initial_offer=460.0,
                    final_fare=480.0,
                    status=RideStatus.COMPLETED,
                    pin_code="4821",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=6, hours=5),
                ),
                Ride(
                    passenger_id=sana.id,
                    driver_id=sana_gul.id,
                    pickup_location="University Town, Peshawar",
                    dropoff_location="Karkhano Market, Peshawar",
                    initial_offer=500.0,
                    final_fare=520.0,
                    status=RideStatus.COMPLETED,
                    pin_code="6194",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=6, hours=2),
                ),
                Ride(
                    passenger_id=bilal.id,
                    driver_id=fawad.id,
                    pickup_location="Saddar Bazaar, Peshawar",
                    dropoff_location="Board Bazaar, Peshawar",
                    initial_offer=200.0,
                    final_fare=210.0,
                    status=RideStatus.COMPLETED,
                    pin_code="3175",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=5, hours=7),
                ),
                Ride(
                    passenger_id=hina.id,
                    driver_id=sana_gul.id,
                    pickup_location="Qissa Khwani Bazaar, Peshawar",
                    dropoff_location="City University (CUSIT), Dalazak Road, Peshawar",
                    initial_offer=420.0,
                    final_fare=430.0,
                    status=RideStatus.COMPLETED,
                    pin_code="9042",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=5, hours=3),
                ),
                Ride(
                    passenger_id=salman.id,
                    driver_id=usman.id,
                    pickup_location="Warsak Road, Peshawar",
                    dropoff_location="Peshawar Ring Road, Peshawar",
                    initial_offer=650.0,
                    final_fare=690.0,
                    status=RideStatus.COMPLETED,
                    pin_code="5528",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=4, hours=9),
                ),
                Ride(
                    passenger_id=abdullah.id,
                    driver_id=fawad.id,
                    pickup_location="Board Bazaar, Peshawar",
                    dropoff_location="Saddar Bazaar, Peshawar",
                    initial_offer=190.0,
                    final_fare=190.0,
                    status=RideStatus.COMPLETED,
                    pin_code="2741",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="parcel",
                    parcel_details="Pharmacy Prescription Package",
                    created_at=now - timedelta(days=4, hours=4),
                ),
                Ride(
                    passenger_id=ayesha_p.id,
                    driver_id=sana_gul.id,
                    pickup_location="Hayatabad Phase 3, Peshawar",
                    dropoff_location="University Road, Peshawar",
                    initial_offer=520.0,
                    final_fare=540.0,
                    status=RideStatus.COMPLETED,
                    pin_code="7419",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=3, hours=10),
                ),
                Ride(
                    passenger_id=bilal.id,
                    driver_id=kamran.id,
                    pickup_location="Karkhano Market, Peshawar",
                    dropoff_location="University Town, Peshawar",
                    initial_offer=450.0,
                    final_fare=460.0,
                    status=RideStatus.COMPLETED,
                    pin_code="8364",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=3, hours=2),
                ),
                Ride(
                    passenger_id=zoya.id,
                    driver_id=sana_gul.id,
                    pickup_location="City University (CUSIT), Dalazak Road, Peshawar",
                    dropoff_location="Qissa Khwani Bazaar, Peshawar",
                    initial_offer=380.0,
                    final_fare=390.0,
                    status=RideStatus.COMPLETED,
                    pin_code="1953",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="parcel",
                    parcel_details="FYP Bound Thesis & Lab Kit",
                    created_at=now - timedelta(days=2, hours=11),
                ),
                Ride(
                    passenger_id=salman.id,
                    driver_id=usman.id,
                    pickup_location="Deans Trade Center, University Road, Peshawar",
                    dropoff_location="Hayatabad Phase 3, Peshawar",
                    initial_offer=600.0,
                    final_fare=620.0,
                    status=RideStatus.COMPLETED,
                    pin_code="6480",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=2, hours=4),
                ),
                Ride(
                    passenger_id=abdullah.id,
                    driver_id=usman.id,
                    pickup_location="Warsak Road, Peshawar",
                    dropoff_location="Peshawar Ring Road, Peshawar",
                    initial_offer=720.0,
                    final_fare=750.0,
                    status=RideStatus.COMPLETED,
                    pin_code="4209",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=1, hours=14),
                ),
                Ride(
                    passenger_id=hina.id,
                    driver_id=sana_gul.id,
                    pickup_location="Board Bazaar, Peshawar",
                    dropoff_location="Saddar Bazaar, Peshawar",
                    initial_offer=330.0,
                    final_fare=340.0,
                    status=RideStatus.COMPLETED,
                    pin_code="5871",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=1, hours=6),
                ),
                Ride(
                    passenger_id=bilal.id,
                    driver_id=fawad.id,
                    pickup_location="University Town, Peshawar",
                    dropoff_location="Karkhano Market, Peshawar",
                    initial_offer=230.0,
                    final_fare=240.0,
                    status=RideStatus.COMPLETED,
                    pin_code="3916",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="parcel",
                    parcel_details="Electronics Spare Parts Box",
                    created_at=now - timedelta(hours=18),
                ),
                Ride(
                    passenger_id=sana.id,
                    driver_id=sana_gul.id,
                    pickup_location="Saddar Bazaar, Peshawar",
                    dropoff_location="City University (CUSIT), Dalazak Road, Peshawar",
                    initial_offer=480.0,
                    final_fare=490.0,
                    status=RideStatus.COMPLETED,
                    pin_code="7724",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(hours=8),
                ),
                # 1 Cancelled trip
                Ride(
                    passenger_id=salman.id,
                    driver_id=None,
                    pickup_location="Qissa Khwani Bazaar, Peshawar",
                    dropoff_location="Board Bazaar, Peshawar",
                    initial_offer=180.0,
                    final_fare=None,
                    status=RideStatus.CANCELLED,
                    pin_code="1182",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(days=1, hours=9),
                ),
                # 1 Clean Active Ongoing Trip with 1 Live SOS Alert (Zoya + Usman Tariq)
                Ride(
                    passenger_id=zoya.id,
                    driver_id=usman.id,
                    pickup_location="Warsak Road, Peshawar",
                    dropoff_location="Peshawar Ring Road, Peshawar",
                    initial_offer=580.0,
                    final_fare=580.0,
                    status=RideStatus.ONGOING,
                    pin_code="7391",
                    women_safe_mode=False,
                    is_emergency=True,
                    service_type="ride",
                    created_at=now - timedelta(minutes=25),
                ),
                # 1 Open Standard Male Passenger Ride (visible to Kamran/Fawad/Usman; hidden from Sana Gul)
                Ride(
                    passenger_id=bilal.id,
                    driver_id=None,
                    pickup_location="Saddar Bazaar, Peshawar",
                    dropoff_location="Board Bazaar, Peshawar",
                    initial_offer=280.0,
                    final_fare=None,
                    status=RideStatus.REQUESTED,
                    pin_code="5042",
                    women_safe_mode=False,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(minutes=10),
                ),
                # 1 Open Women Safe Mode Female Passenger Ride (visible ONLY to Sana Gul; hidden from male drivers)
                Ride(
                    passenger_id=hina.id,
                    driver_id=None,
                    pickup_location="Hayatabad Phase 3, Peshawar",
                    dropoff_location="Deans Trade Center, University Road, Peshawar",
                    initial_offer=510.0,
                    final_fare=None,
                    status=RideStatus.REQUESTED,
                    pin_code="8293",
                    women_safe_mode=True,
                    is_emergency=False,
                    service_type="ride",
                    created_at=now - timedelta(minutes=5),
                ),
            ]
            db.add_all(seeded_rides)

        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        if should_close:
            db.close()


def reset_and_seed_clean_db():
    """Drop all tables, recreate schema, and seed realistic Peshawar FYP data."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    seed_demo_users()


if __name__ == "__main__":
    reset_and_seed_clean_db()
    print("Clean realistic Peshawar database reset & seeding completed successfully.")
