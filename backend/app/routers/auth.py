from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)
from app.database import get_db
from app.models.user import User, UserRole
from app.schemas.serializers import serialize_user
from app.schemas.user import (
    AuthTokenResponse,
    LoginRequest,
    UserCreate,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=AuthTokenResponse)
def login_user(credentials: LoginRequest, db: Session = Depends(get_db)):
    """
    Authenticate a Passenger, Driver, or Admin using Phone Number or Email + Password.
    Returns a signed HS256 JWT access token and user profile.
    """
    raw_identifier = credentials.identifier.strip()
    normalized_phone = raw_identifier.replace(" ", "").replace("-", "")
    if normalized_phone.startswith("+92"):
        normalized_phone = "0" + normalized_phone[3:]

    user = (
        db.query(User)
        .filter(
            or_(
                User.phone_number == raw_identifier,
                User.phone_number == normalized_phone,
                User.email == raw_identifier.lower(),
            )
        )
        .first()
    )

    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone/email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been suspended by HumSafar Peshawar Operations.",
        )

    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    token = create_access_token(
        {
            "sub": str(user.id),
            "role": role_val,
            "gender": user.gender,
            "name": user.name,
        }
    )

    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=serialize_user(user, mask_phone=False),
    )


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(user_in: UserCreate, db: Session = Depends(get_db)):
    """
    Register a new Passenger or Driver account with hashed password and return a JWT token.
    Admin accounts cannot be self-registered.
    """
    if user_in.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin accounts cannot be created via public registration.",
        )

    cleaned_phone = user_in.phone_number.strip().replace(" ", "").replace("-", "")
    existing_phone = db.query(User).filter(User.phone_number == cleaned_phone).first()
    if existing_phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phone number is already registered.",
        )

    cleaned_email = user_in.email.strip().lower() if user_in.email else None
    if cleaned_email:
        existing_email = db.query(User).filter(User.email == cleaned_email).first()
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email address is already registered.",
            )

    db_user = User(
        name=user_in.name.strip(),
        phone_number=cleaned_phone,
        email=cleaned_email,
        password_hash=hash_password(user_in.password),
        role=user_in.role,
        gender=(user_in.gender or "male").lower(),
        vehicle_type=user_in.vehicle_type if user_in.role == UserRole.DRIVER else None,
        plate_number=user_in.plate_number if user_in.role == UserRole.DRIVER else None,
        is_verified=(user_in.role == UserRole.PASSENGER),  # Drivers require Admin KYC approval
        is_active=True,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    role_val = db_user.role.value if hasattr(db_user.role, "value") else str(db_user.role)
    token = create_access_token(
        {
            "sub": str(db_user.id),
            "role": role_val,
            "gender": db_user.gender,
            "name": db_user.name,
        }
    )

    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=serialize_user(db_user, mask_phone=False),
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the currently authenticated user profile from JWT."""
    return serialize_user(current_user, mask_phone=False)


@router.get("/users", response_model=List[UserResponse])
def get_users(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Admin-only: List registered users with masked phone numbers."""
    users = db.query(User).offset(skip).limit(limit).all()
    return [serialize_user(u, mask_phone=True) for u in users]


@router.get("/users/{user_id}", response_model=UserResponse)
def get_user_by_id(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve user details by ID (phone masked unless requesting own profile)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    is_self = current_user.id == user.id
    return serialize_user(user, mask_phone=not is_self)
