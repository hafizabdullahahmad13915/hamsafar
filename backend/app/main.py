import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.database import engine, Base
import app.models  # Ensures all SQLAlchemy models are registered before create_all
from app.seed import seed_demo_users
from app.routers import auth_router, rides_router, bids_router, ws_router, admin_router
from app.websocket import ws_manager


def run_migrations(db_engine):
    """
    Ensure SQLite database columns for safety, JWT auth, KP plates, and parcel delivery exist.
    """
    with db_engine.connect() as conn:
        try:
            user_cols = [c[1] for c in conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()]
            if user_cols:
                if "gender" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN gender VARCHAR(20) DEFAULT 'male'")
                if "vehicle_type" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN vehicle_type VARCHAR(80) DEFAULT 'Mini Car (Suzuki Alto)'")
                if "is_verified" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT 0")
                if "email" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN email VARCHAR(120)")
                if "password_hash" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255)")
                if "plate_number" not in user_cols:
                    conn.exec_driver_sql("ALTER TABLE users ADD COLUMN plate_number VARCHAR(30)")

            ride_cols = [c[1] for c in conn.exec_driver_sql("PRAGMA table_info(rides)").fetchall()]
            if ride_cols:
                if "women_safe_mode" not in ride_cols:
                    conn.exec_driver_sql("ALTER TABLE rides ADD COLUMN women_safe_mode BOOLEAN DEFAULT 0")
                if "is_emergency" not in ride_cols:
                    conn.exec_driver_sql("ALTER TABLE rides ADD COLUMN is_emergency BOOLEAN DEFAULT 0")
                if "service_type" not in ride_cols:
                    conn.exec_driver_sql("ALTER TABLE rides ADD COLUMN service_type VARCHAR(20) DEFAULT 'ride'")
                if "parcel_details" not in ride_cols:
                    conn.exec_driver_sql("ALTER TABLE rides ADD COLUMN parcel_details VARCHAR(255)")

            # Clean up any duplicate bids per (ride_id, driver_id), keeping only the latest bid row
            bid_cols = [c[1] for c in conn.exec_driver_sql("PRAGMA table_info(bids)").fetchall()]
            if bid_cols:
                conn.exec_driver_sql(
                    """
                    DELETE FROM bids
                    WHERE id NOT IN (
                        SELECT MAX(id) FROM bids GROUP BY ride_id, driver_id
                    )
                    """
                )
                conn.exec_driver_sql(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_bids_ride_driver ON bids (ride_id, driver_id)"
                )
            conn.commit()
        except Exception as e:
            print(f"Migration check notice: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    ws_manager.set_loop(asyncio.get_running_loop())
    run_migrations(engine)
    Base.metadata.create_all(bind=engine)
    seed_demo_users()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="2.0.0",
    description="Backend REST API for HumSafar Peshawar Ride-Hailing, Women Safe Mode & Quick-Commerce Platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "*",
        "https://hamsafar-smoky.vercel.app",
    ],
    allow_origin_regex=r"https?://.*",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
def health_check():
    """Health check endpoint to verify backend service status."""
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "city": "Peshawar, KP",
        "version": "2.0.0",
    }


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to HumSafar Peshawar Ride-Hailing & Quick-Commerce API",
        "documentation": "/docs",
        "openapi_json": "/openapi.json",
        "health": "/health",
    }


# Include Modular API Routers under /api/v1
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(rides_router, prefix=settings.API_V1_STR)
app.include_router(bids_router, prefix=settings.API_V1_STR)
app.include_router(ws_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)

# Direct router mounts
app.include_router(auth_router)
app.include_router(rides_router)
app.include_router(bids_router)
app.include_router(ws_router)
app.include_router(admin_router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
