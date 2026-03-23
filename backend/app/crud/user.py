from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.user import User
from app.services.auth import hash_password


def get_by_username(db: Session, username: str) -> User | None:
    return db.query(User).filter(User.username == username).first()


def get_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(User.email == email).first()


def create_user(db: Session, username: str, email: str, password: str) -> User:
    user = User(username=username, email=email, hashed_password=hash_password(password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def touch_last_login(db: Session, user: User) -> None:
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()


def update_canvas_credentials(
    db: Session, user: User, canvas_base_url: str, canvas_access_token: str
) -> User:
    user.canvas_base_url     = canvas_base_url.rstrip("/")
    user.canvas_access_token = canvas_access_token
    db.commit()
    db.refresh(user)
    return user
