import io
from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient
from minio.error import S3Error
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.minio_client import (
    generate_presigned_upload_url,
    minio_service,
)
from app.main import app
from app.models.models import MediaType, Track


@pytest.fixture
def media_test_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    session = TestingSessionLocal()
    yield client, session

    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


def test_minio_service_generate_presigned_upload_url():
    """Testa geração de URL pré-assinada de upload no utilitário minio_service."""
    with patch.object(minio_service, "ensure_bucket_exists", return_value=True):
        with patch.object(
            minio_service.client,
            "get_presigned_url",
            return_value="http://localhost:9000/karaokeijo-media/tracks/geral/audio/test.mp3?sig=123",
        ) as mock_get_url:
            url = minio_service.generate_presigned_upload_url(
                object_name="tracks/geral/audio/test.mp3",
                content_type="audio/mpeg",
                expires_minutes=15,
            )
            assert "karaokeijo-media" in url
            mock_get_url.assert_called_once()

            # Testa helper em nível de módulo
            helper_url = generate_presigned_upload_url(
                object_name="tracks/geral/audio/test.mp3",
                content_type="audio/mpeg",
            )
            assert helper_url == url


def test_request_media_upload_endpoint(media_test_db):
    """Testa o endpoint POST /api/admin/media/request-upload para áudio, vídeo e letras."""
    client, _ = media_test_db

    with patch.object(minio_service, "ensure_bucket_exists", return_value=True):
        with patch.object(
            minio_service.client,
            "get_presigned_url",
            return_value="http://minio:9000/presigned-put-url",
        ):
            # 1. Requisição de upload de áudio
            res_audio = client.post(
                "/api/admin/media/request-upload",
                json={
                    "filename": "Raça Negra - Cheia de Manias.mp3",
                    "content_type": "audio/mpeg",
                    "folder": "nacionais/pagode",
                    "file_category": "audio",
                },
            )
            assert res_audio.status_code == 200
            data = res_audio.json()
            assert data["upload_url"] == "http://minio:9000/presigned-put-url"
            assert data["expires_in_seconds"] == 900
            assert data["object_key"].startswith("tracks/nacionais/pagode/audio/")
            assert "Cheia_de_Manias.mp3" in data["object_key"]

            # 2. Requisição de upload de vídeo com pasta padrão (geral)
            res_video = client.post(
                "/api/admin/media/request-upload",
                json={
                    "filename": "clip.mp4",
                    "content_type": "video/mp4",
                    "folder": "",
                    "file_category": "video",
                },
            )
            assert res_video.status_code == 200
            data_video = res_video.json()
            assert data_video["object_key"].startswith("tracks/geral/video/")
            assert "clip.mp4" in data_video["object_key"]


def test_confirm_media_upload_success_audio(media_test_db):
    """Testa o endpoint POST /api/admin/media/confirm-upload criando nova Track."""
    client, session = media_test_db

    mock_stat = MagicMock()
    mock_stat.size = 1048576

    with patch.object(minio_service, "stat_object", return_value=mock_stat):
        res = client.post(
            "/api/admin/media/confirm-upload",
            json={
                "object_key": "tracks/nacionais/audio/a1b2c3d4_Evidencias.mp3",
                "title": "Evidências",
                "artist": "Chitãozinho & Xororó",
                "media_type": "local_audio",
                "duration": 290.0,
                "folder": "nacionais",
            },
        )
        assert res.status_code == 201
        data = res.json()
        assert data["title"] == "Evidências"
        assert data["artist"] == "Chitãozinho & Xororó"
        assert data["media_type"] == "local_audio"
        assert data["object_key"] == "tracks/nacionais/audio/a1b2c3d4_Evidencias.mp3"
        assert "/karaokeijo-media/" in data["streaming_url"]

        # Verifica persistência no SQLite
        track = session.query(Track).filter(Track.title == "Evidências").first()
        assert track is not None
        assert track.artist == "Chitãozinho & Xororó"
        assert track.media_path_or_url == "tracks/nacionais/audio/a1b2c3d4_Evidencias.mp3"


def test_confirm_media_upload_inferred_artist_and_title(media_test_db):
    """Testa inferência automática de artista e título quando não informados."""
    client, session = media_test_db

    mock_stat = MagicMock()
    with patch.object(minio_service, "stat_object", return_value=mock_stat):
        res = client.post(
            "/api/admin/media/confirm-upload",
            json={
                "object_key": "tracks/rock/audio/9999_Legiao_Urbana - Pais_e_Filhos.mp3",
            },
        )
        assert res.status_code == 201
        data = res.json()
        assert data["artist"] == "Legiao Urbana"
        assert data["title"] == "Pais e Filhos"


def test_confirm_media_upload_object_not_found(media_test_db):
    """Testa erro 400 se o arquivo não estiver presente no MinIO após upload."""
    client, _ = media_test_db

    # Simula erro de NoSuchKey no MinIO
    with patch.object(minio_service, "stat_object", side_effect=Exception("NoSuchKey: Object does not exist")):
        res = client.post(
            "/api/admin/media/confirm-upload",
            json={
                "object_key": "tracks/geral/audio/arquivo_fantasma.mp3",
                "title": "Fantasma",
                "artist": "Ninguém",
            },
        )
        assert res.status_code == 400
        assert "não foi localizado no MinIO" in res.json()["detail"]


def test_confirm_media_upload_lrc_association(media_test_db):
    """Testa upload de arquivo .lrc e sua associação direta com Track existente."""
    client, session = media_test_db

    # Cria track pré-existente sem letra
    track = Track(
        title="Tempo Perdido",
        artist="Legião Urbana",
        media_type=MediaType.LOCAL_AUDIO.value,
        media_path_or_url="tracks/rock/audio/tempo_perdido.mp3",
    )
    session.add(track)
    session.commit()
    session.refresh(track)
    track_id = track.id

    mock_stat = MagicMock()
    mock_lrc_content = b"[00:01.00] Todos os dias quando acordo\n[00:05.00] N\xc3\xa3o tenho mais o tempo que passou"
    mock_get_obj = MagicMock()
    mock_get_obj.read.return_value = mock_lrc_content

    with patch.object(minio_service, "stat_object", return_value=mock_stat):
        with patch.object(minio_service.client, "get_object", return_value=mock_get_obj):
            res = client.post(
                "/api/admin/media/confirm-upload",
                json={
                    "object_key": "tracks/rock/lyrics/tempo_perdido.lrc",
                    "track_id": track_id,
                },
            )
            assert res.status_code == 201
            data = res.json()
            assert data["id"] == track_id
            assert "[00:01.00]" in data["lyrics_lrc"]

            # Verifica no banco
            session.expire_all()
            updated_track = session.query(Track).filter(Track.id == track_id).first()
            assert updated_track.lyrics_lrc is not None
            assert "[00:01.00]" in updated_track.lyrics_lrc


def test_list_media_folders_endpoint(media_test_db):
    """Testa listagem de pastas combinando SQLite e MinIO."""
    client, session = media_test_db

    # Cria faixas com pastas personalizadas
    t1 = Track(
        title="Samba 1",
        artist="Artista 1",
        media_type=MediaType.LOCAL_AUDIO.value,
        media_path_or_url="tracks/samba/audio/samba1.mp3",
    )
    t2 = Track(
        title="Sertanejo 1",
        artist="Artista 2",
        media_type=MediaType.LOCAL_AUDIO.value,
        media_path_or_url="tracks/sertanejo/audio/sertanejo1.mp3",
    )
    session.add_all([t1, t2])
    session.commit()

    with patch.object(minio_service, "list_folders", return_value=["forro", "rock"]):
        res = client.get("/api/admin/media/folders")
        assert res.status_code == 200
        data = res.json()
        assert "folders" in data
        folders = data["folders"]
        assert "geral" == folders[0]  # Prioridade para 'geral'
        assert "samba" in folders
        assert "sertanejo" in folders
        assert "forro" in folders
        assert "rock" in folders
