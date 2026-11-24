from datetime import timedelta
from typing import Any, Dict, List, Optional
import os
import json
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

    def set_public_read_policy(self, bucket_name: Optional[str] = None) -> None:
        """Applies a public read policy to the bucket for direct browser streaming."""
        target_bucket = bucket_name or self.bucket_name
        policy = {
            "Version": "2012-10-17",
            "Statement": [
                {
                    "Effect": "Allow",
                    "Principal": {"AWS": ["*"]},
                    "Action": ["s3:GetBucketLocation", "s3:ListBucket"],
                    "Resource": [f"arn:aws:s3:::{target_bucket}"],
                },
                {
                    "Effect": "Allow",
                    "Principal": {"AWS": ["*"]},
                    "Action": ["s3:GetObject"],
                    "Resource": [f"arn:aws:s3:::{target_bucket}/*"],
                },
            ],
        }
        try:
            self.client.set_bucket_policy(target_bucket, json.dumps(policy))
        except Exception:
            pass

    def ensure_bucket_exists(self, bucket_name: Optional[str] = None) -> bool:
        """Checks if bucket exists and creates it if missing."""
        target_bucket = bucket_name or self.bucket_name
        try:
            if not self.client.bucket_exists(target_bucket):
                self.client.make_bucket(target_bucket)
                self.set_public_read_policy(target_bucket)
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

    def generate_presigned_upload_url(
        self,
        object_name: str,
        content_type: str = "application/octet-stream",
        expires_minutes: int = 15,
        bucket_name: Optional[str] = None,
    ) -> str:
        """
        Generates a Presigned PUT URL for direct client upload to MinIO.
        Ensures bucket existence and returns the presigned upload URL.

        :param object_name: Normalized object key in MinIO (e.g. tracks/nacionais/audio/uuid_song.mp3)
        :param content_type: MIME type of the file
        :param expires_minutes: Expiration duration in minutes (default 15 min)
        :param bucket_name: Target bucket (defaults to settings.MINIO_BUCKET_NAME)
        :return: Presigned PUT URL string
        """
        target_bucket = bucket_name or self.bucket_name
        duration = timedelta(minutes=expires_minutes)

        try:
            self.ensure_bucket_exists(target_bucket)
            url = self.client.get_presigned_url(
                method="PUT",
                bucket_name=target_bucket,
                object_name=object_name,
                expires=duration,
            )
            return url
        except Exception as e:
            raise RuntimeError(f"Falha ao gerar URL pré-assinada de upload para '{object_name}': {e}") from e

    def stat_object(self, object_name: str, bucket_name: Optional[str] = None):
        """Retrieves metadata of an object or raises an exception if not found."""
        target_bucket = bucket_name or self.bucket_name
        return self.client.stat_object(target_bucket, object_name)

    def object_exists(self, object_name: str, bucket_name: Optional[str] = None) -> bool:
        """Checks whether an object exists in MinIO."""
        try:
            self.stat_object(object_name, bucket_name=bucket_name)
            return True
        except Exception:
            return False

    def list_folders(self, prefix: str = "tracks/", bucket_name: Optional[str] = None) -> List[str]:
        """Lists directory prefixes/folders found under the prefix in MinIO."""
        target_bucket = bucket_name or self.bucket_name
        folders = set()
        try:
            self.ensure_bucket_exists(target_bucket)
            objects = self.client.list_objects(target_bucket, prefix=prefix, recursive=True)
            for obj in objects:
                clean_name = obj.object_name
                if clean_name.startswith(prefix):
                    rel = clean_name[len(prefix):].lstrip("/")
                    parts = rel.split("/")
                    if len(parts) >= 1 and parts[0]:
                        folders.add(parts[0])
        except Exception:
            pass
        return sorted(list(folders))


# Global service instance
minio_service = MinioService()


def get_track_storage_prefix(
    owner_id: Optional[Any] = None,
    is_public_library: bool = False,
) -> str:
    """
    Retorna o prefixo de armazenamento multi-tenant no MinIO:
    - Biblioteca pública licenciada: 'shared/tracks/'
    - Upload privado de assinante (SaaS): 'tenants/{owner_id}/tracks/'
    - Modo Home local (owner_id=None e privado): 'tracks/'
    """
    if is_public_library:
        return "shared/tracks/"
    if owner_id is not None:
        return f"tenants/{owner_id}/tracks/"
    return "tracks/"


def build_track_object_key(
    sanitized_folder: str,
    file_category: str,
    file_uuid: str,
    clean_filename: str,
    owner_id: Optional[Any] = None,
    is_public_library: bool = False,
) -> str:
    """Monta a chave completa do objeto de mídia no MinIO respeitando o isolamento multi-tenant."""
    prefix = get_track_storage_prefix(owner_id=owner_id, is_public_library=is_public_library)
    return f"{prefix}{sanitized_folder}/{file_category}/{file_uuid}_{clean_filename}"


def get_media_url(object_name: str, expires_seconds: int = 3600) -> str:
    """Helper shortcut function to get a presigned URL for audio, video or .lrc files."""
    return minio_service.get_media_presigned_url(object_name=object_name, expires_seconds=expires_seconds)


def generate_presigned_upload_url(
    object_name: str,
    content_type: str = "application/octet-stream",
    expires_minutes: int = 15,
) -> str:
    """Helper shortcut function to generate a presigned PUT upload URL."""
    return minio_service.generate_presigned_upload_url(
        object_name=object_name,
        content_type=content_type,
        expires_minutes=expires_minutes,
    )

