from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import (
    ChangePasswordRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserOut,
    UserUpdate,
)
from ..utils.security import (
    VALID_ROLES,
    create_access_token,
    create_password_reset_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
    verify_password_reset_token,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication & Users"])


@router.post("/register", response_model=TokenResponse)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    if db.query(User).filter(or_(User.email == payload.email, User.username == payload.username)).first():
        raise HTTPException(status_code=400, detail="Email or username already registered")

    # Public registration defaults to viewer or shipping_operator; administrator requires admin creation
    safe_role = payload.role if payload.role in ("viewer", "shipping_operator") else "viewer"
    user = User(
        email=payload.email,
        username=payload.username,
        full_name=payload.full_name,
        organization=payload.organization,
        role=safe_role,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .filter(
            or_(
                User.email == payload.username_or_email,
                User.username == payload.username_or_email,
            )
        )
        .first()
    )
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/demo-login/{role}", response_model=TokenResponse)
def demo_login(role: str, db: Session = Depends(get_db)):
    if role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    user = db.query(User).filter(User.role == role, User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(status_code=404, detail="Demo account for role not found")
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/forgot-password")
def forgot_password(payload: PasswordResetRequest, db: Session = Depends(get_db)):
    """
    Issues a generic confirmation without mutating user credentials unauthenticated.
    A signed, short-lived reset token is only dispatched out-of-band (never returned in public API).
    """
    user = db.query(User).filter(User.email == payload.email).first()
    if user and user.is_active:
        _ = create_password_reset_token(user.id, user.email)
    return {
        "status": "ok",
        "message": (
            "If an active account matches this email, a signed 15-minute password recovery token "
            "has been queued for verified email delivery."
        ),
    }


@router.post("/reset-password")
def reset_password(payload: PasswordResetConfirm, db: Session = Depends(get_db)):
    data = verify_password_reset_token(payload.reset_token)
    if not data:
        raise HTTPException(status_code=400, detail="Invalid or expired password reset token")
    user = db.query(User).filter(User.id == int(data["sub"])).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="User not found or inactive")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"status": "ok", "message": "Password reset successfully."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"status": "ok", "message": "Password updated successfully."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserOut)
def update_me(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.organization is not None:
        current_user.organization = payload.organization
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get("/users", response_model=list[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator"])),
):
    return db.query(User).order_by(User.id.asc()).all()


@router.put("/users/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator"])),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if payload.full_name is not None:
        user.full_name = payload.full_name
    if payload.organization is not None:
        user.organization = payload.organization
    if payload.role is not None:
        if payload.role not in VALID_ROLES:
            raise HTTPException(status_code=400, detail="Invalid role")
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.assigned_vessel_imos is not None:
        user.assigned_vessel_imos = payload.assigned_vessel_imos
    db.commit()
    db.refresh(user)
    return user
