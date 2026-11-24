import os
from typing import AsyncGenerator, Generator, Optional
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

# ==========================================
# Engine Síncrono (SQLite / PostgreSQL)
# ==========================================
sync_url = settings.sync_database_url
is_sqlite = sync_url.startswith("sqlite")

connect_args = {}
engine_kwargs = {"echo": settings.DEBUG, "pool_pre_ping": True}

if is_sqlite:
    connect_args["check_same_thread"] = False
    db_path = sync_url.replace("sqlite:///", "")
    if db_path and not db_path.startswith(":memory:"):
        db_dir = os.path.dirname(os.path.abspath(db_path))
        if db_dir:
            os.makedirs(db_dir, exist_ok=True)
else:
    # Pool tuning para PostgreSQL em produção SaaS
    engine_kwargs["pool_size"] = 10
    engine_kwargs["max_overflow"] = 20

engine = create_engine(
    sync_url,
    connect_args=connect_args,
    **engine_kwargs,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# ==========================================
# Engine Assíncrono Opcional (PostgreSQL asyncpg / SQLite aiosqlite)
# ==========================================
async_engine = None
AsyncSessionLocal = None
try:
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

    if settings.DATABASE_URL.startswith(("postgresql+asyncpg://", "sqlite+aiosqlite://")):
        async_engine = create_async_engine(
            settings.async_database_url,
            echo=settings.DEBUG,
            pool_pre_ping=True,
        )
        AsyncSessionLocal = async_sessionmaker(
            bind=async_engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autoflush=False,
            autocommit=False,
        )
except Exception:
    async_engine = None
    AsyncSessionLocal = None

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that provides a transactional database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


async def get_async_db() -> AsyncGenerator[Optional[object], None]:
    """FastAPI async dependency when async_engine (asyncpg/aiosqlite) is enabled."""
    if AsyncSessionLocal is None:
        raise RuntimeError(
            "AsyncSessionLocal não está configurado. Defina DATABASE_URL com driver async (ex: postgresql+asyncpg://)."
        )
    async with AsyncSessionLocal() as session:
        yield session


def _add_column_if_missing(conn, table_name: str, column_name: str, ddl_type: str) -> None:
    """Adiciona coluna de forma idempotente compatível com SQLite e PostgreSQL."""
    inspector = inspect(conn)
    if table_name not in inspector.get_table_names():
        return
    existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
    if column_name not in existing_cols:
        conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {ddl_type}"))


def init_db() -> None:
    """Cria todas as tabelas e aplica migrações incrementais compatíveis com SQLite e PostgreSQL."""
    from app.models import models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    uuid_ddl = "UUID" if engine.dialect.name == "postgresql" else "CHAR(32)"
    bool_false_ddl = "BOOLEAN NOT NULL DEFAULT FALSE" if engine.dialect.name == "postgresql" else "BOOLEAN NOT NULL DEFAULT 0"
    float_zero_ddl = "DOUBLE PRECISION NOT NULL DEFAULT 0.0" if engine.dialect.name == "postgresql" else "REAL NOT NULL DEFAULT 0.0"

    try:
        with engine.begin() as conn:
            # Colunas legadas de tracks
            _add_column_if_missing(conn, "tracks", "cover_image_url", "TEXT")
            # Biblioteca híbrida / multi-tenant em tracks
            _add_column_if_missing(conn, "tracks", "is_public_library", bool_false_ddl)
            _add_column_if_missing(conn, "tracks", "owner_id", uuid_ddl)

            # Colunas de pontuação e multi-tenant em participants
            _add_column_if_missing(conn, "participants", "score_music", float_zero_ddl)
            _add_column_if_missing(conn, "participants", "score_quiz", float_zero_ddl)
            _add_column_if_missing(conn, "participants", "total_score", float_zero_ddl)
            _add_column_if_missing(conn, "participants", "bonus_consensus", float_zero_ddl)
            _add_column_if_missing(conn, "participants", "owner_id", uuid_ddl)

            # Colunas em quiz_questions
            _add_column_if_missing(conn, "quiz_questions", "ai_reviewed", bool_false_ddl)
            _add_column_if_missing(conn, "quiz_questions", "owner_id", uuid_ddl)

            # Isolamento multi-tenant nas demais tabelas
            _add_column_if_missing(conn, "game_sessions", "owner_id", uuid_ddl)
            _add_column_if_missing(conn, "playlists", "owner_id", uuid_ddl)
            _add_column_if_missing(conn, "queue_items", "owner_id", uuid_ddl)
            _add_column_if_missing(conn, "session_settings", "owner_id", uuid_ddl)

            # Coluna de onboarding pós-checkout em users
            _add_column_if_missing(conn, "users", "needs_password_setup", bool_false_ddl)
    except Exception as e:
        print(f"[DB migration] Error during automatic migration: {e}")
