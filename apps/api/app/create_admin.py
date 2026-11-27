import getpass
import sys
from argon2 import PasswordHasher
from .db import Base, engine, SessionLocal
from .models import User


def main():
    username = input("Administrator username: ").strip()
    password = getpass.getpass("Password (12+ characters): ")
    if len(username) < 3 or len(password) < 12:
        sys.exit("Username or password too short")
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        if db.query(User).filter_by(username=username).first():
            sys.exit("Username already exists")
        db.add(
            User(
                username=username,
                password_hash=PasswordHasher().hash(password),
                role="admin",
                onboarding_done=True,
            )
        )
        db.commit()
        print("Administrator created")
    finally:
        db.close()


if __name__ == "__main__":
    main()
