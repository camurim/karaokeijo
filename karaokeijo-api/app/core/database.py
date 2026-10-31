import os
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

# SQLite requires check_same_thread: False when accessed across multiple threads in FastAPI
connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args["check_same_thread"] = False
    # Ensure directory exists for sqlite file if specified
    db_path = settings.DATABASE_URL.replace("sqlite:///", "")
    if db_path and not db_path.startswith(":memory:"):
        db_dir = os.path.dirname(os.path.abspath(db_path))
        if db_dir:
            os.makedirs(db_dir, exist_ok=True)

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    echo=settings.DEBUG,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that provides a transactional database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create all database tables defined in models and run schema migrations."""
    # Import models here to ensure they are registered with Base.metadata
    from app.models import models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    try:
        with engine.connect() as conn:
            # Check tracks table
            tracks_info = conn.execute(text("PRAGMA table_info(tracks)")).fetchall()
            existing_track_cols = [col[1] for col in tracks_info]
            if "cover_image_url" not in existing_track_cols:
                conn.execute(text("ALTER TABLE tracks ADD COLUMN cover_image_url TEXT"))

            # Check participants table for scores
            part_info = conn.execute(text("PRAGMA table_info(participants)")).fetchall()
            existing_part_cols = [col[1] for col in part_info]
            if "score_music" not in existing_part_cols:
                conn.execute(text("ALTER TABLE participants ADD COLUMN score_music REAL NOT NULL DEFAULT 0.0"))
            if "score_quiz" not in existing_part_cols:
                conn.execute(text("ALTER TABLE participants ADD COLUMN score_quiz REAL NOT NULL DEFAULT 0.0"))
            if "total_score" not in existing_part_cols:
                conn.execute(text("ALTER TABLE participants ADD COLUMN total_score REAL NOT NULL DEFAULT 0.0"))
            if "bonus_consensus" not in existing_part_cols:
                conn.execute(text("ALTER TABLE participants ADD COLUMN bonus_consensus REAL NOT NULL DEFAULT 0.0"))

            # Check quiz_questions table for ai_reviewed
            quiz_info = conn.execute(text("PRAGMA table_info(quiz_questions)")).fetchall()
            existing_quiz_cols = [col[1] for col in quiz_info]
            if "ai_reviewed" not in existing_quiz_cols:
                conn.execute(text("ALTER TABLE quiz_questions ADD COLUMN ai_reviewed BOOLEAN NOT NULL DEFAULT 0"))

            conn.commit()
    except Exception as e:
        print(f"[DB migration] Error during automatic migration: {e}")
