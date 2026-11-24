from typing import Literal, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "Karaokeijo API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True
    API_V1_STR: str = "/api/v1"

    # Modo de Operação: 'home' (local SQLite + PIN) ou 'saas' (multi-tenant PostgreSQL + JWT)
    APP_MODE: Literal["home", "saas"] = "home"

    # PIN obrigatório no modo 'home' para liberar rotas /api/admin/* via header X-Home-Pin
    HOME_MODE_SECRET_PIN: str = ""

    # Banco de Dados (SQLite no modo Home ou PostgreSQL no modo SaaS)
    # Ex SaaS: postgresql+asyncpg://user:pass@localhost:5432/karaokeijo
    DATABASE_URL: str = "sqlite:///./karaokeijo.db"

    # Autenticação JWT (Modo SaaS)
    JWT_SECRET_KEY: str = "karaokeijo-dev-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # Regras de Assinatura / Trial SaaS
    TRIAL_DAYS: int = 3
    GRACE_PERIOD_DAYS: int = 3

    # Gateway de Pagamento & Faturamento (/api/billing)
    PAYMENT_PROVIDER: Literal["stripe", "mercadopago", "asaas"] = "stripe"
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRICE_SINGLE_PASS: str = ""
    STRIPE_PRICE_PRO_RECURRING: str = ""
    BILLING_SUCCESS_URL: str = "http://localhost:5173/admin?checkout=success&session_id={CHECKOUT_SESSION_ID}"
    BILLING_CANCEL_URL: str = "http://localhost:5173/admin?checkout=canceled"
    BILLING_PORTAL_RETURN_URL: str = "http://localhost:5173/admin"
    PLAN_CURRENCY: str = "BRL"
    PLAN_SINGLE_PASS_PRICE_CENTS: int = 2990
    PLAN_PRO_RECURRING_PRICE_CENTS: int = 1990
    PLAN_SINGLE_PASS_DAYS: int = 30

    # MinIO / S3 Storage
    MINIO_ENDPOINT: str = "localhost:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_BUCKET_NAME: str = "karaokeijo-media"
    MINIO_SECURE: bool = False
    MINIO_REGION: str = "us-east-1"

    # Presigned URL default expiration in seconds (1 hour)
    MINIO_PRESIGNED_EXPIRATION_SECONDS: int = 3600

    # Mobile Interface Base URL (used in QR code generation)
    MOBILE_BASE_URL: str = "http://localhost:5173/mobile"

    # LRCLIB API URL
    LRCLIB_API_URL: str = "https://lrclib.net/api"

    # AI Generativa / Quiz Review
    AI_API_KEY: Optional[str] = None
    AI_MODEL_NAME: str = "gemini-3.5-flash"
    AI_PROVIDER: Optional[str] = None
    AI_BASE_URL: Optional[str] = None

    @property
    def is_saas_mode(self) -> bool:
        return self.APP_MODE.lower() == "saas"

    @property
    def is_home_mode(self) -> bool:
        return self.APP_MODE.lower() == "home"

    @property
    def sync_database_url(self) -> str:
        """
        Normaliza DATABASE_URL para o driver síncrono do SQLAlchemy
        caso uma URL async (ex: postgresql+asyncpg:// ou sqlite+aiosqlite://) seja fornecida.
        """
        url = self.DATABASE_URL
        if url.startswith("postgresql+asyncpg://"):
            return url.replace("postgresql+asyncpg://", "postgresql+psycopg2://", 1)
        if url.startswith("sqlite+aiosqlite://"):
            return url.replace("sqlite+aiosqlite://", "sqlite://", 1)
        return url

    @property
    def async_database_url(self) -> str:
        """
        Normaliza DATABASE_URL para o driver assíncrono do SQLAlchemy (asyncpg / aiosqlite).
        """
        url = self.DATABASE_URL
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+asyncpg://", 1)
        if url.startswith("postgresql+psycopg2://"):
            return url.replace("postgresql+psycopg2://", "postgresql+asyncpg://", 1)
        if url.startswith("sqlite:///"):
            return url.replace("sqlite:///", "sqlite+aiosqlite:///", 1)
        return url

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()
