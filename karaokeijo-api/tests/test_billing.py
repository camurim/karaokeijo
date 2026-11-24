from datetime import datetime, timezone
import hashlib
import hmac
import json
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import decode_jwt_token
from app.main import app
from app.models.models import PlanType, SubscriptionStatus, User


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


def _sign_stripe_payload(payload_bytes: bytes, secret: str) -> str:
    ts = str(int(datetime.now(timezone.utc).timestamp()))
    signed = f"{ts}.".encode("utf-8") + payload_bytes
    sig = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


def test_billing_plans_and_checkout_modes():
    _, _ = _setup_test_db()
    orig_mode = settings.APP_MODE
    try:
        settings.APP_MODE = "saas"
        client = TestClient(app)

        # 1. GET /api/billing/plans
        plans_res = client.get("/api/billing/plans")
        assert plans_res.status_code == 200, plans_res.text
        plans_data = plans_res.json()
        plan_ids = [p["id"] for p in plans_data["plans"]]
        assert plan_ids == ["trial", "single_pass", "pro_recurring"]
        assert plans_data["grace_period_days"] == 3

        # 2. Checkout direto pela Landing Page (single_pass -> mode='payment', cria conta pendente)
        lp_res = client.post(
            "/api/billing/create-checkout",
            json={
                "plan_id": "single_pass",
                "user_email": "comprador@landing.com",
                "full_name": "Comprador Landing",
            },
        )
        assert lp_res.status_code == 200, lp_res.text
        lp_data = lp_res.json()
        assert lp_data["mode"] == "payment"
        assert lp_data["is_new_account"] is True
        assert lp_data["checkout_url"].startswith("https://")

        # 3. Checkout de usuário logado (pro_recurring -> mode='subscription')
        reg = client.post(
            "/api/auth/register",
            json={
                "email": "pro@karaokeijo.com",
                "password": "password123",
                "full_name": "Assinante Pro",
            },
        ).json()
        headers = {"Authorization": f"Bearer {reg['access_token']}"}

        sub_res = client.post(
            "/api/billing/create-checkout",
            json={"plan_id": "pro_recurring"},
            headers=headers,
        )
        assert sub_res.status_code == 200, sub_res.text
        sub_data = sub_res.json()
        assert sub_data["mode"] == "subscription"
        assert sub_data["is_new_account"] is False

        # 4. Customer Portal
        portal_res = client.post("/api/billing/customer-portal", headers=headers)
        assert portal_res.status_code == 200, portal_res.text
        assert portal_res.json()["portal_url"].startswith("https://")
    finally:
        settings.APP_MODE = orig_mode
        app.dependency_overrides.clear()


def test_webhook_signature_idempotency_and_lifecycle():
    _, SessionLocal = _setup_test_db()
    orig_mode = settings.APP_MODE
    orig_secret = settings.STRIPE_WEBHOOK_SECRET
    try:
        settings.APP_MODE = "saas"
        settings.STRIPE_WEBHOOK_SECRET = "whsec_test_secret_12345"
        client = TestClient(app)

        # Cria comprador via Landing Page (needs_password_setup=True)
        lp_data = client.post(
            "/api/billing/create-checkout",
            json={
                "plan_id": "pro_recurring",
                "user_email": "novocliente@karaokeijo.com",
                "full_name": "Novo Cliente",
            },
        ).json()
        user_id = lp_data["user_id"]

        # 1. Assinatura inválida -> 400
        bad_payload = json.dumps({"id": "evt_bad", "type": "checkout.session.completed"}).encode("utf-8")
        bad_res = client.post(
            "/api/billing/webhook",
            content=bad_payload,
            headers={"Stripe-Signature": "t=12345,v1=assinatura_invalida"},
        )
        assert bad_res.status_code == 400

        # 2. checkout.session.completed válido -> ativa assinatura (30d + 3d carência) e gera onboarding_token
        evt_checkout = {
            "id": "evt_checkout_001",
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "client_reference_id": user_id,
                    "customer": "cus_stripe_999",
                    "mode": "subscription",
                    "metadata": {"plan_id": "pro_recurring", "user_id": user_id},
                }
            },
        }
        body_1 = json.dumps(evt_checkout).encode("utf-8")
        sig_1 = _sign_stripe_payload(body_1, settings.STRIPE_WEBHOOK_SECRET)
        res_1 = client.post("/api/billing/webhook", content=body_1, headers={"Stripe-Signature": sig_1})
        assert res_1.status_code == 200, res_1.text
        d1 = res_1.json()
        assert d1["already_processed"] is False
        assert d1["action"] == "subscription_activated"
        assert d1["subscription_status"] == SubscriptionStatus.ACTIVE.value
        assert d1["onboarding_token"] is not None
        decoded_onboarding = decode_jwt_token(d1["onboarding_token"], expected_type="onboarding")
        assert decoded_onboarding["sub"] == user_id

        db = SessionLocal()
        user = db.query(User).filter(User.email == "novocliente@karaokeijo.com").first()
        assert user.subscription_status == SubscriptionStatus.ACTIVE.value
        assert user.plan_type == PlanType.RECURRING.value
        assert user.stripe_customer_id == "cus_stripe_999"
        assert (user.grace_period_end - user.current_period_end).days == 3
        db.close()

        # 3. Reenvio do mesmo evento -> Idempotente (already_processed=True)
        res_dup = client.post("/api/billing/webhook", content=body_1, headers={"Stripe-Signature": sig_1})
        assert res_dup.status_code == 200
        assert res_dup.json()["already_processed"] is True
        assert res_dup.json()["action"] == "ignored_duplicate"

        # 4. invoice.payment_failed -> entra em grace_period com 3 dias de carência
        evt_failed = {
            "id": "evt_failed_002",
            "type": "invoice.payment_failed",
            "data": {"object": {"customer": "cus_stripe_999"}},
        }
        body_2 = json.dumps(evt_failed).encode("utf-8")
        sig_2 = _sign_stripe_payload(body_2, settings.STRIPE_WEBHOOK_SECRET)
        res_2 = client.post("/api/billing/webhook", content=body_2, headers={"Stripe-Signature": sig_2})
        assert res_2.status_code == 200
        assert res_2.json()["subscription_status"] == SubscriptionStatus.GRACE_PERIOD.value

        # 5. customer.subscription.deleted -> marca one_time mantendo acesso até fim do período + 3 dias carência
        evt_deleted = {
            "id": "evt_deleted_003",
            "type": "customer.subscription.deleted",
            "data": {"object": {"customer": "cus_stripe_999"}},
        }
        body_3 = json.dumps(evt_deleted).encode("utf-8")
        sig_3 = _sign_stripe_payload(body_3, settings.STRIPE_WEBHOOK_SECRET)
        res_3 = client.post("/api/billing/webhook", content=body_3, headers={"Stripe-Signature": sig_3})
        assert res_3.status_code == 200
        assert res_3.json()["action"] == "subscription_canceled_keep_paid_period"

        db = SessionLocal()
        user = db.query(User).filter(User.email == "novocliente@karaokeijo.com").first()
        assert user.plan_type == PlanType.ONE_TIME.value
        assert user.grace_period_end > datetime.utcnow()
        db.close()
    finally:
        settings.APP_MODE = orig_mode
        settings.STRIPE_WEBHOOK_SECRET = orig_secret
        app.dependency_overrides.clear()


if __name__ == "__main__":
    test_billing_plans_and_checkout_modes()
    test_webhook_signature_idempotency_and_lifecycle()
    print("ALL BILLING & WEBHOOK TESTS PASSED!")
