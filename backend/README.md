# 🚗 HumSafar Backend API (FastAPI + SQLAlchemy)

Backend architecture for **HumSafar** — A Ride-Hailing FYP Platform featuring passenger ride requests and real-time driver bidding.

---

## 📁 Project Structure

```text
backend/
├── .env                  # Local environment configuration
├── .env.example          # Environment variables template
├── requirements.txt      # Python dependencies
├── README.md             # Setup guide and API documentation
└── app/
    ├── __init__.py
    ├── main.py           # FastAPI initialization, CORS & lifespan events
    ├── database.py       # SQLAlchemy SQLite engine & session dependency
    ├── core/
    │   ├── __init__.py
    │   └── config.py     # Pydantic Settings & environment variables
    ├── models/           # SQLAlchemy ORM Database Models
    │   ├── __init__.py
    │   ├── user.py       # User model (passenger & driver)
    │   ├── ride.py       # Ride model & RideStatus enum
    │   └── bid.py        # Driver Bid model & BidStatus enum
    ├── schemas/          # Pydantic v2 Request/Response Validation Schemas
    │   ├── __init__.py
    │   ├── user.py       # UserCreate, UserResponse, UserUpdate
    │   ├── ride.py       # RideCreate, RideResponse, RideUpdateStatus
    │   └── bid.py        # BidCreate, BidResponse, BidUpdateStatus
    └── routers/          # Modular API Endpoints
        ├── __init__.py
        ├── auth.py       # User registration & lookup endpoints
        ├── rides.py      # Ride creation, listings, & status management
        └── bids.py       # Driver bidding & passenger bid acceptance
```

---

## 🛠️ Setup Instructions (Windows / PowerShell)

### Step 1: Open Terminal in `backend/` Directory
```powershell
cd "c:\ypppp\HumSafar Ride-Hailing Prototype\backend"
```

### Step 2: Create Python Virtual Environment
Agar system mein Python 3.10+ installed hai:
```powershell
python -m venv venv
```
*(Ya `py -m venv venv`)*

### Step 3: Activate Virtual Environment
PowerShell mein:
```powershell
.\venv\Scripts\Activate.ps1
```
*Note: Agar script execution policy error aaye, to ek dafa ye run karein:*
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process
```
Command Prompt (cmd) ke liye:
```cmd
venv\Scripts\activate.bat
```

### Step 4: Install Dependencies
```powershell
pip install --upgrade pip
pip install -r requirements.txt
```

### Step 5: Run FastAPI Development Server
```powershell
uvicorn app.main:app --reload --port 8000
```
Server start hone ke baad automatic `humsafar.db` SQLite database create ho jayega.

---

## 🌐 API Verification & Interactive Docs

- **Interactive Swagger UI:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc UI:** [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Health Check Endpoint:** [http://localhost:8000/health](http://localhost:8000/health)

---

## 📑 Core Database Models Summary

| Model | Key Fields | Description |
| :--- | :--- | :--- |
| **`User`** | `id`, `name`, `phone_number`, `role` (`passenger`/`driver`), `rating`, `is_active`, `created_at` | System users with role-based attributes |
| **`Ride`** | `id`, `passenger_id`, `driver_id`, `pickup_location`, `dropoff_location`, `initial_offer`, `final_fare`, `status`, `pin_code`, `created_at` | Ride lifecycle (`REQUESTED` ➔ `BIDDING` ➔ `ACCEPTED` ➔ `ONGOING` ➔ `COMPLETED` / `CANCELLED`) |
| **`Bid`** | `id`, `ride_id`, `driver_id`, `proposed_fare`, `status` (`PENDING`/`ACCEPTED`/`REJECTED`), `created_at` | Counter offers by drivers for rides |

---

## 🚦 Phase 2 API Endpoints

### 👥 Database Seeding (Automatic on startup)
- **Passenger**: Abdullah (`03001234567`, role: `passenger`)
- **Driver**: Khan Driver (`03007654321`, role: `driver`)

### 🚖 Ride Endpoints (`/rides`)
- `POST /rides/`: Create a new ride request with automatic 4-digit PIN generation and status `REQUESTED`
- `GET /rides/available`: Get all rides with status `REQUESTED` or `BIDDING` for drivers
- `GET /rides/{ride_id}`: Fetch detailed ride information (including passenger, driver, and bids)
- `POST /rides/{ride_id}/start`: Verify passenger 4-digit PIN provided by driver and transition to `ONGOING`
- `POST /rides/{ride_id}/complete`: Complete ride and set status to `COMPLETED`

### 💰 Bidding Endpoints (`/bids` & `/rides/{ride_id}/bids`)
- `POST /rides/{ride_id}/bids`: Driver sends counter-offer (`driver_id`, `proposed_fare`). Status transitions to `BIDDING`
- `GET /rides/{ride_id}/bids`: Passenger views all driver bids received for this ride
- `POST /bids/{bid_id}/accept`: Passenger accepts bid. Winning bid set to `ACCEPTED`, other bids set to `REJECTED`, driver assigned, `final_fare` updated, ride status set to `ACCEPTED`
