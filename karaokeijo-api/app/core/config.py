from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "Karaokeijo API"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = True
    API_V1_STR: str = "/api/v1"

    # SQLite / Database
    DATABASE_URL: str = "sqlite:///./karaokeijo.db"

    # MinIO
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

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()
