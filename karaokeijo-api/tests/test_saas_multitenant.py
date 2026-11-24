import asyncio
from datetime import datetime, timedelta
import uuid
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.minio_client import build_track_object_key
from app.core.websocket_manager import ConnectionManager, build_room_key
from app.main import app
from app.models.models import PlanType, SubscriptionStatus, Track, User


def _setup_test_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return engine, TestingSessionLocal


def test_home_mode_pin_protection():
    _, _ = _setup_test_db()
    orig_mode = settings.APP_MODE
    orig_pin = settings.HOME_MODE_SECRET_PIN
    try:
        settings.APP_MODE = "home"
        settings.HOME_MODE_SECRET_PIN = "9876"
        client = TestClient(app)

        # /api/auth/me funciona sem JWT retornando home_admin
        me_res = client.get("/api/auth/me")
        assert me_res.status_code == 200, me_res.text
        me_data = me_res.json()
        assert me_data["full_name"] == "home_admin"
        assert me_data["app_mode"] == "home"

        # /api/admin/* sem PIN -> 401
        res_no_pin = client.get("/api/admin/tracks")
        assert res_no_pin.status_code == 401

        # /api/admin/* com PIN errado -> 401
        res_bad_pin = client.get("/api/admin/tracks", headers={"X-Home-Pin": "0000"})
        assert res_bad_pin.status_code == 401

        # /api/admin/* com PIN correto -> 200
        res_ok = client.get("/api/admin/tracks", headers={"X-Home-Pin": "9876"})
        assert res_ok.status_code == 200
    finally:
        settings.APP_MODE = orig_mode
        settings.HOME_MODE_SECRET_PIN = orig_pin
        app.dependency_overrides.clear()


def test_saas_auth_trial_grace_and_expired_402():
    _, SessionLocal = _setup_test_db()
    orig_mode = settings.APP_MODE
    try:
        settings.APP_MODE = "saas"
        client = TestClient(app)

        # 1. Registro com trial 3d + carência 3d
        reg = client.post(
            "/api/auth/register",
            json={
                "email": "dono1@karaokeijo.com",
                "password": "senha-segura-123",
                "full_name": "Carlos Assinante",
            },
        )
        assert reg.status_code == 201, reg.text
        reg_data = reg.json()
        access_token = reg_data["access_token"]
        refresh_token = reg_data["refresh_token"]
        user_data = reg_data["user"]

        assert user_data["subscription_status"] == SubscriptionStatus.TRIALING.value
        assert user_data["plan_type"] == PlanType.TRIAL.value
        assert user_data["days_remaining"] == 3
        assert user_data["in_grace_period"] is False

        # 2. Login e Refresh
        login = client.post(
            "/api/auth/login",
            json={"email": "dono1@karaokeijo.com", "password": "senha-segura-123"},
        )
        assert login.status_code == 200
        assert "access_token" in login.json()

        refreshed = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
        assert refreshed.status_code == 200

        # 3. Acesso normal durante trial
        headers = {"Authorization": f"Bearer {access_token}"}
        res_trial = client.get("/api/admin/tracks", headers=headers)
        assert res_trial.status_code == 200
        assert "X-Subscription-Warning" not in res_trial.headers

        # 4. Simula período de carência (current_period_end < now <= grace_period_end)
        db = SessionLocal()
        user = db.query(User).filter(User.email == "dono1@karaokeijo.com").first()
        user.current_period_end = datetime.utcnow() - timedelta(days=1)
        user.grace_period_end = datetime.utcnow() + timedelta(days=2)
        db.commit()
        db.close()

        res_grace = client.get("/api/admin/tracks", headers=headers)
        assert res_grace.status_code == 200
        assert res_grace.headers.get("X-Subscription-Warning") == "grace_period"

        db = SessionLocal()
        user = db.query(User).filter(User.email == "dono1@karaokeijo.com").first()
        assert user.subscription_status == SubscriptionStatus.GRACE_PERIOD.value
        db.close()

        # 5. Simula assinatura expirada (now > grace_period_end) -> HTTP 402
        db = SessionLocal()
        user = db.query(User).filter(User.email == "dono1@karaokeijo.com").first()
        user.current_period_end = datetime.utcnow() - timedelta(days=5)
        user.grace_period_end = datetime.utcnow() - timedelta(days=2)
        db.commit()
        db.close()

        res_expired_admin = client.get("/api/admin/tracks", headers=headers)
        assert res_expired_admin.status_code == 402

        res_expired_session = client.post(
            "/api/player/session",
            json={"game_mode": "infinite", "total_songs_limit": 10, "selection_mode": "random"},
            headers=headers,
        )
        assert res_expired_session.status_code == 402

        # /api/auth/me continua acessível para billing/renovação
        res_me_expired = client.get("/api/auth/me", headers=headers)
        assert res_me_expired.status_code == 200
        assert res_me_expired.json()["subscription_status"] == SubscriptionStatus.EXPIRED.value
        assert res_me_expired.json()["is_subscription_valid"] is False
    finally:
        settings.APP_MODE = orig_mode
        app.dependency_overrides.clear()


def test_hybrid_catalog_and_minio_prefixes():
    _, SessionLocal = _setup_test_db()
    orig_mode = settings.APP_MODE
    try:
        settings.APP_MODE = "saas"
        client = TestClient(app)

        # Cria dois assinantes distintos
        r1 = client.post(
            "/api/auth/register",
            json={"email": "tenant_a@karaokeijo.com", "password": "password123", "full_name": "Tenant A"},
        ).json()
        r2 = client.post(
            "/api/auth/register",
            json={"email": "tenant_b@karaokeijo.com", "password": "password123", "full_name": "Tenant B"},
        ).json()

        h1 = {"Authorization": f"Bearer {r1['access_token']}"}
        h2 = {"Authorization": f"Bearer {r2['access_token']}"}

        # Insere música pública licenciada no banco
        db = SessionLocal()
        db.add(
            Track(
                owner_id=None,
                is_public_library=True,
                title="Evidências",
                artist="Chitãozinho & Xororó",
                media_type="local_audio",
                media_path_or_url="shared/tracks/nacionais/audio/abc_evidencias.mp3",
            )
        )
        db.commit()
        db.close()

        # Tenant A e Tenant B cadastram suas músicas privadas
        assert client.post(
            "/api/admin/tracks",
            json={
                "title": "Privada A",
                "artist": "Artista A",
                "media_type": "local_audio",
                "media_path_or_url": f"tenants/{r1['user']['id']}/tracks/geral/audio/a.mp3",
            },
            headers=h1,
        ).status_code == 201

        assert client.post(
            "/api/admin/tracks",
            json={
                "title": "Privada B",
                "artist": "Artista B",
                "media_type": "local_audio",
                "media_path_or_url": f"tenants/{r2['user']['id']}/tracks/geral/audio/b.mp3",
            },
            headers=h2,
        ).status_code == 201

        titles_a = {t["title"] for t in client.get("/api/admin/tracks", headers=h1).json()}
        titles_b = {t["title"] for t in client.get("/api/admin/tracks", headers=h2).json()}

        assert titles_a == {"Evidências", "Privada A"}
        assert titles_b == {"Evidências", "Privada B"}

        # Valida prefixos MinIO
        uid = uuid.uuid4()
        assert build_track_object_key("rock", "audio", "1234", "song.mp3", owner_id=uid).startswith(
            f"tenants/{uid}/tracks/rock/audio/"
        )
        assert build_track_object_key("rock", "audio", "1234", "song.mp3", is_public_library=True).startswith(
            "shared/tracks/rock/audio/"
        )
    finally:
        settings.APP_MODE = orig_mode
        app.dependency_overrides.clear()


def test_websocket_room_isolation():
    class FakeWebSocket:
        def __init__(self):
            self.accepted = False
            self.messages = []

        async def accept(self):
            self.accepted = True

        async def send_text(self, text: str):
            self.messages.append(text)

    async def _run():
        mgr = ConnectionManager()
        ws_a = FakeWebSocket()
        ws_b = FakeWebSocket()

        room_a = build_room_key(owner_id="tenant-a", session_id=1)
        room_b = build_room_key(owner_id="tenant-b", session_id=2)

        await mgr.connect(ws_a, client_type="player", room_key=room_a, owner_id="tenant-a", session_id=1)
        await mgr.connect(ws_b, client_type="player", room_key=room_b, owner_id="tenant-b", session_id=2)

        sent = await mgr.broadcast("TRACK_STARTED", {"title": "Só na festa A"}, room_key=room_a)
        assert sent == 1
        assert len(ws_a.messages) == 1
        assert len(ws_b.messages) == 0

    asyncio.run(_run())


if __name__ == "__main__":
    test_home_mode_pin_protection()
    test_saas_auth_trial_grace_and_expired_402()
    test_hybrid_catalog_and_minio_prefixes()
    test_websocket_room_isolation()
    print("ALL SAAS & HOME MULTI-TENANT TESTS PASSED!")
