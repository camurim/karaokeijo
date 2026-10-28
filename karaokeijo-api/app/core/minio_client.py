from datetime import timedelta
from typing import Optional
import os
import mimetypes
from minio import Minio
from minio.error import S3Error
from app.core.config import settings

# Recognized extensions for Karaokeijo media & lyrics
ALLOWED_MEDIA_EXTENSIONS = {
    # Audio
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    # Video
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mkv": "video/x-matroska",
    # Lyrics
    ".lrc": "text/plain",
    ".txt": "text/plain",
}


class MinioService:
    """Service wrapper for MinIO SDK interactions."""

    def __init__(
        self,
        endpoint: Optional[str] = None,
        access_key: Optional[str] = None,
        secret_key: Optional[str] = None,
        bucket_name: Optional[str] = None,
        secure: Optional[bool] = None,
        region: Optional[str] = None,
    ):
        self.endpoint = endpoint or settings.MINIO_ENDPOINT
        self.access_key = access_key or settings.MINIO_ACCESS_KEY
        self.secret_key = secret_key or settings.MINIO_SECRET_KEY
        self.bucket_name = bucket_name or settings.MINIO_BUCKET_NAME
        self.secure = secure if secure is not None else settings.MINIO_SECURE
        self.region = region or settings.MINIO_REGION

        self._client: Optional[Minio] = None

    @property
    def client(self) -> Minio:
        """Lazy-loaded Minio client instance."""
        if self._client is None:
            self._client = Minio(
                endpoint=self.endpoint,
                access_key=self.access_key,
                secret_key=self.secret_key,
                secure=self.secure,
                region=self.region,
            )
        return self._client

    def ensure_bucket_exists(self, bucket_name: Optional[str] = None) -> bool:
        """Checks if bucket exists and creates it if missing."""
        target_bucket = bucket_name or self.bucket_name
        try:
            if not self.client.bucket_exists(target_bucket):
                self.client.make_bucket(target_bucket)
            return True
        except S3Error as e:
            # MinIO might not be available or credentials invalid
            raise RuntimeError(f"Error checking/creating MinIO bucket '{target_bucket}': {e}") from e

    def get_presigned_url(
        self,
        object_name: str,
        bucket_name: Optional[str] = None,
        expires_seconds: Optional[int] = None,
        response_headers: Optional[dict] = None,
    ) -> str:
        """
        Generates a Presigned GET URL for an object stored in MinIO.

        :param object_name: Path or key of the object in the bucket (e.g. 'tracks/song1.mp3')
        :param bucket_name: Target bucket (defaults to settings.MINIO_BUCKET_NAME)
        :param expires_seconds: Lifetime of the presigned URL in seconds (default: 3600s)
        :param response_headers: Optional HTTP headers to override in the response (e.g. response-content-type)
        :return: Presigned URL string
        """
        target_bucket = bucket_name or self.bucket_name
        duration = timedelta(
            seconds=expires_seconds if expires_seconds is not None else settings.MINIO_PRESIGNED_EXPIRATION_SECONDS
        )

        try:
            url = self.client.get_presigned_url(
                method="GET",
                bucket_name=target_bucket,
                object_name=object_name,
                expires=duration,
                response_headers=response_headers,
            )
            return url
        except Exception as e:
            raise RuntimeError(f"Failed to generate presigned URL for '{object_name}': {e}") from e

    def get_media_presigned_url(
        self,
        object_name: str,
        bucket_name: Optional[str] = None,
        expires_seconds: Optional[int] = None,
        inline: bool = True,
    ) -> str:
        """
        Utility specifically for audio (MP3, OGG), video (MP4) and lyrics (.lrc).
        Configures appropriate Content-Type and Content-Disposition headers for browser streaming.
        """
        _, ext = os.path.splitext(object_name.lower())
        content_type = ALLOWED_MEDIA_EXTENSIONS.get(ext)

        if not content_type:
            content_type, _ = mimetypes.guess_type(object_name)

        response_headers = {}
        if content_type:
            response_headers["response-content-type"] = content_type

        disposition_type = "inline" if inline else "attachment"
        filename = os.path.basename(object_name)
        response_headers["response-content-disposition"] = f'{disposition_type}; filename="{filename}"'

        return self.get_presigned_url(
            object_name=object_name,
            bucket_name=bucket_name,
            expires_seconds=expires_seconds,
            response_headers=response_headers,
        )


# Global service instance
minio_service = MinioService()


def get_media_url(object_name: str, expires_seconds: int = 3600) -> str:
    """Helper shortcut function to get a presigned URL for audio, video or .lrc files."""
    return minio_service.get_media_presigned_url(object_name=object_name, expires_seconds=expires_seconds)
