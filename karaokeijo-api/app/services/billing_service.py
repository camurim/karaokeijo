from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import logging
import secrets
from typing import Any, Dict, List, Optional, Tuple
import uuid
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_onboarding_token, hash_password
from app.models.models import BillingWebhookEvent, PlanType, SubscriptionStatus, User
from app.schemas.schemas import BillingPlanRead, BillingPlansResponse

logger = logging.getLogger("karaokeijo.billing")

try:
    import stripe as stripe_sdk
except ImportError:  # pragma: no cover
    stripe_sdk = None


COMMON_BENEFITS = [
    "Participantes ilimitados por festa",
    "Upload ilimitado de músicas, vídeos e letras LRC no storage isolado",
    "Acesso completo à biblioteca compartilhada licenciada",
    "Telão Web + App Desktop nativo (Linux/Windows) + Controle Mobile por QR Code",
    "Modo Campeonato, Votação Popular e Quiz Musical com IA",
]


class BillingService:
    """
    Serviço desacoplado de faturamento e assinaturas.
    Suporta Stripe SDK (padrão) com validação criptográfica de webhooks e
    abstração preparada para outros gateways configuráveis via PAYMENT_PROVIDER.
    """

    def __init__(self) -> None:
        self.provider = settings.PAYMENT_PROVIDER.lower()

    # ==========================================
    # 1. Catálogo de Planos
    # ==========================================
    def get_plans(self) -> BillingPlansResponse:
        plans: List[BillingPlanRead] = [
            BillingPlanRead(
                id="trial",
                name="Teste Grátis (3 Dias)",
                description="Experimente todos os recursos do Karaokeijo por 3 dias sem cartão de crédito.",
                plan_type=PlanType.TRIAL,
                checkout_mode=None,
                price_cents=0,
                currency=settings.PLAN_CURRENCY,
                billing_interval="trial",
                duration_days=settings.TRIAL_DAYS,
                grace_period_days=settings.GRACE_PERIOD_DAYS,
                requires_credit_card=False,
                benefits=COMMON_BENEFITS,
            ),
            BillingPlanRead(
                id="single_pass",
                name="Passe Avulso (30 Dias)",
                description="Pagamento único sem renovação automática. Ideal para festas e eventos.",
                plan_type=PlanType.ONE_TIME,
                checkout_mode="payment",
                price_cents=settings.PLAN_SINGLE_PASS_PRICE_CENTS,
                currency=settings.PLAN_CURRENCY,
                billing_interval="one_time",
                duration_days=settings.PLAN_SINGLE_PASS_DAYS,
                grace_period_days=settings.GRACE_PERIOD_DAYS,
                requires_credit_card=False,
                benefits=COMMON_BENEFITS + ["Sem renovação automática — pague apenas quando precisar"],
            ),
            BillingPlanRead(
                id="pro_recurring",
                name="Plano Pro Mensal",
                description="Assinatura mensal recorrente com acesso contínuo e gestão simplificada.",
                plan_type=PlanType.RECURRING,
                checkout_mode="subscription",
                price_cents=settings.PLAN_PRO_RECURRING_PRICE_CENTS,
                currency=settings.PLAN_CURRENCY,
                billing_interval="month",
                duration_days=30,
                grace_period_days=settings.GRACE_PERIOD_DAYS,
                requires_credit_card=True,
                benefits=COMMON_BENEFITS + [
                    "Renovação automática mensal com portal de autoatendimento",
                    "Carência de 3 dias em caso de falha de cobrança",
                ],
            ),
        ]
        return BillingPlansResponse(
            provider=self.provider,
            grace_period_days=settings.GRACE_PERIOD_DAYS,
            grace_period_policy=(
                f"Após o vencimento do período contratado ou falha de pagamento, o assinante mantém "
                f"acesso por mais {settings.GRACE_PERIOD_DAYS} dias de carência (grace_period) antes do bloqueio."
            ),
            plans=plans,
        )

    def _get_plan_config(self, plan_id: str) -> BillingPlanRead:
        for plan in self.get_plans().plans:
            if plan.id == plan_id:
                return plan
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Plano '{plan_id}' não encontrado.",
        )

    # ==========================================
    # 2. Resolução / Criação de Conta para Checkout
    # ==========================================
    def resolve_or_create_checkout_user(
        self,
        db: Session,
        current_user: Optional[User],
        user_email: Optional[str],
        full_name: Optional[str] = None,
    ) -> Tuple[User, bool]:
        """
        Retorna (User, is_new_account).
        - Se já autenticado no modo SaaS, usa o usuário logado.
        - Se vindo da Landing Page com user_email, associa ao usuário existente ou cria conta pendente.
        """
        if current_user is not None and isinstance(current_user, User):
            return current_user, False

        if not user_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Informe 'user_email' para iniciar o checkout sem estar autenticado.",
            )

        existing = db.query(User).filter(User.email == user_email).first()
        if existing:
            return existing, False

        # Cria conta pendente para liberação instantânea via webhook
        inferred_name = (full_name or user_email.split("@")[0].replace(".", " ").title()).strip()
        temp_password = secrets.token_urlsafe(24)
        user = User(
            email=user_email,
            hashed_password=hash_password(temp_password),
            full_name=inferred_name,
            is_superadmin=False,
            subscription_status=SubscriptionStatus.EXPIRED.value,
            plan_type=PlanType.ONE_TIME.value,
            needs_password_setup=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user, True

    # ==========================================
    # 3. Criação de Sessão de Checkout Hospedada
    # ==========================================
    def create_checkout_session(
        self,
        db: Session,
        plan_id: str,
        current_user: Optional[User] = None,
        user_email: Optional[str] = None,
        full_name: Optional[str] = None,
        success_url: Optional[str] = None,
        cancel_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        plan = self._get_plan_config(plan_id)
        if plan.checkout_mode not in ("payment", "subscription"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O plano 'trial' não requer checkout; use /api/auth/register.",
            )

        user, is_new_account = self.resolve_or_create_checkout_user(
            db=db,
            current_user=current_user,
            user_email=user_email,
            full_name=full_name,
        )

        target_success = success_url or settings.BILLING_SUCCESS_URL
        target_cancel = cancel_url or settings.BILLING_CANCEL_URL
        metadata = {
            "user_id": str(user.id),
            "plan_id": plan.id,
            "plan_type": plan.plan_type.value,
            "is_new_account": "true" if is_new_account else "false",
        }

        if self.provider == "stripe":
            return self._create_stripe_checkout(
                user=user,
                plan=plan,
                success_url=target_success,
                cancel_url=target_cancel,
                metadata=metadata,
                is_new_account=is_new_account,
            )

        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=f"Provedor de pagamento '{self.provider}' ainda não implementado neste ambiente.",
        )

    def _create_stripe_checkout(
        self,
        user: User,
        plan: BillingPlanRead,
        success_url: str,
        cancel_url: str,
        metadata: Dict[str, str],
        is_new_account: bool,
    ) -> Dict[str, Any]:
        mode = plan.checkout_mode  # 'payment' ou 'subscription'

        if stripe_sdk is not None and settings.STRIPE_SECRET_KEY:
            stripe_sdk.api_key = settings.STRIPE_SECRET_KEY
            price_id = (
                settings.STRIPE_PRICE_SINGLE_PASS
                if plan.id == "single_pass"
                else settings.STRIPE_PRICE_PRO_RECURRING
            )

            if price_id:
                line_items = [{"price": price_id, "quantity": 1}]
            else:
                price_data: Dict[str, Any] = {
                    "currency": plan.currency.lower(),
                    "unit_amount": plan.price_cents,
                    "product_data": {
                        "name": f"Karaokeijo — {plan.name}",
                        "description": plan.description,
                    },
                }
                if mode == "subscription":
                    price_data["recurring"] = {"interval": "month"}
                line_items = [{"price_data": price_data, "quantity": 1}]

            session_kwargs: Dict[str, Any] = {
                "mode": mode,
                "line_items": line_items,
                "client_reference_id": str(user.id),
                "metadata": metadata,
                "success_url": success_url,
                "cancel_url": cancel_url,
            }
            if user.stripe_customer_id:
                session_kwargs["customer"] = user.stripe_customer_id
            else:
                session_kwargs["customer_email"] = user.email

            session = stripe_sdk.checkout.Session.create(**session_kwargs)
            return {
                "checkout_url": session.url,
                "session_id": session.id,
                "provider": "stripe",
                "mode": mode,
                "plan_id": plan.id,
                "user_id": user.id,
                "is_new_account": is_new_account,
            }

        # Fallback determinístico quando STRIPE_SECRET_KEY não está configurada (dev/testes)
        fake_session_id = f"cs_test_{uuid.uuid4().hex[:24]}"
        return {
            "checkout_url": f"https://checkout.stripe.com/c/pay/{fake_session_id}?plan={plan.id}&mode={mode}",
            "session_id": fake_session_id,
            "provider": "stripe",
            "mode": mode,
            "plan_id": plan.id,
            "user_id": user.id,
            "is_new_account": is_new_account,
        }

    # ==========================================
    # 4. Portal do Assinante (Gerenciar Cartão / Faturas / Cancelar)
    # ==========================================
    def create_customer_portal_session(
        self,
        db: Session,
        user: User,
        return_url: Optional[str] = None,
    ) -> Dict[str, str]:
        target_return = return_url or settings.BILLING_PORTAL_RETURN_URL

        if self.provider != "stripe":
            raise HTTPException(
                status_code=status.HTTP_501_NOT_IMPLEMENTED,
                detail=f"Portal do cliente não suportado para '{self.provider}'.",
            )

        if stripe_sdk is not None and settings.STRIPE_SECRET_KEY:
            stripe_sdk.api_key = settings.STRIPE_SECRET_KEY
            customer_id = user.stripe_customer_id
            if not customer_id:
                customer = stripe_sdk.Customer.create(
                    email=user.email,
                    name=user.full_name,
                    metadata={"user_id": str(user.id)},
                )
                customer_id = customer.id
                user.stripe_customer_id = customer_id
                user.gateway_customer_id = customer_id
                db.commit()

            portal = stripe_sdk.billing_portal.Session.create(
                customer=customer_id,
                return_url=target_return,
            )
            return {"portal_url": portal.url, "provider": "stripe"}

        customer_id = user.stripe_customer_id or f"cus_test_{user.id.hex[:14]}"
        if not user.stripe_customer_id:
            user.stripe_customer_id = customer_id
            user.gateway_customer_id = customer_id
            db.commit()

        return {
            "portal_url": f"https://billing.stripe.com/p/session/test_{customer_id}?return_url={target_return}",
            "provider": "stripe",
        }

    # ==========================================
    # 5. Verificação Criptográfica de Webhook (Stripe-Signature)
    # ==========================================
    def verify_and_parse_webhook(
        self,
        payload_bytes: bytes,
        signature_header: Optional[str],
    ) -> Dict[str, Any]:
        webhook_secret = (settings.STRIPE_WEBHOOK_SECRET or "").strip()
        if not webhook_secret:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="STRIPE_WEBHOOK_SECRET não configurado no servidor.",
            )

        if not signature_header:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Header 'Stripe-Signature' ausente.",
            )

        if stripe_sdk is not None:
            try:
                event = stripe_sdk.Webhook.construct_event(
                    payload=payload_bytes,
                    sig_header=signature_header,
                    secret=webhook_secret,
                )
                return dict(event)
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Assinatura do webhook inválida: {exc}",
                )

        # Validação criptográfica nativa compatível com o padrão Stripe (t=...,v1=...)
        parsed_sig: Dict[str, List[str]] = {}
        for item in signature_header.split(","):
            if "=" in item:
                k, v = item.strip().split("=", 1)
                parsed_sig.setdefault(k, []).append(v)

        timestamps = parsed_sig.get("t", [])
        v1_sigs = parsed_sig.get("v1", [])
        if not timestamps or not v1_sigs:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Formato do header 'Stripe-Signature' inválido.",
            )

        ts_str = timestamps[0]
        try:
            ts_int = int(ts_str)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Timestamp inválido no header 'Stripe-Signature'.",
            )

        now_ts = int(datetime.now(timezone.utc).timestamp())
        if abs(now_ts - ts_int) > 300:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Timestamp do webhook expirado (fora da tolerância de 300s).",
            )

        signed_payload = f"{ts_str}.".encode("utf-8") + payload_bytes
        expected_sig = hmac.new(
            webhook_secret.encode("utf-8"),
            signed_payload,
            hashlib.sha256,
        ).hexdigest()

        if not any(hmac.compare_digest(expected_sig, sig) for sig in v1_sigs):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assinatura criptográfica do webhook inválida.",
            )

        try:
            return json.loads(payload_bytes.decode("utf-8"))
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Payload JSON inválido no webhook: {exc}",
            )

    # ==========================================
    # 6. Processamento Idempotente de Eventos de Webhook
    # ==========================================
    def _find_user_from_event_object(self, db: Session, obj: Dict[str, Any]) -> Optional[User]:
        # 1. client_reference_id ou metadata.user_id
        metadata = obj.get("metadata") or {}
        candidate_id = obj.get("client_reference_id") or metadata.get("user_id")
        if candidate_id:
            try:
                user_uuid = uuid.UUID(str(candidate_id))
                user = db.query(User).filter(User.id == user_uuid).first()
                if user:
                    return user
            except ValueError:
                pass

        # 2. stripe_customer_id / customer
        customer_id = obj.get("customer")
        if customer_id:
            user = db.query(User).filter(User.stripe_customer_id == str(customer_id)).first()
            if user:
                return user

        # 3. E-mail do cliente
        customer_details = obj.get("customer_details") or {}
        email = (
            obj.get("customer_email")
            or customer_details.get("email")
            or metadata.get("user_email")
        )
        if email:
            return db.query(User).filter(User.email == str(email).strip().lower()).first()

        return None

    def _extract_period_end(self, obj: Dict[str, Any], default_days: int = 30) -> datetime:
        # Tenta obter current_period_end diretamente ou nas linhas da fatura (invoice.paid)
        raw_ts = obj.get("current_period_end")
        if not raw_ts:
            lines = (obj.get("lines") or {}).get("data") or []
            if lines and isinstance(lines[0], dict):
                raw_ts = (lines[0].get("period") or {}).get("end")
        if raw_ts:
            try:
                return datetime.fromtimestamp(int(raw_ts), tz=timezone.utc).replace(tzinfo=None)
            except Exception:
                pass
        return datetime.utcnow() + timedelta(days=default_days)

    def process_webhook_event(self, db: Session, event: Dict[str, Any]) -> Dict[str, Any]:
        event_id = str(event.get("id") or f"evt_anon_{uuid.uuid4().hex[:16]}")
        event_type = str(event.get("type") or "unknown")
        data_obj = (event.get("data") or {}).get("object") or {}

        # Idempotência: se já processado, retorna 200 sem re-executar efeitos colaterais
        existing_evt = (
            db.query(BillingWebhookEvent)
            .filter(BillingWebhookEvent.event_id == event_id)
            .first()
        )
        if existing_evt:
            return {
                "received": True,
                "event_id": event_id,
                "event_type": event_type,
                "already_processed": True,
                "action": "ignored_duplicate",
                "user_id": existing_evt.user_id,
                "subscription_status": None,
                "onboarding_token": None,
            }

        user = self._find_user_from_event_object(db, data_obj)
        action = "ignored_unhandled_event"
        onboarding_token: Optional[str] = None
        now = datetime.utcnow()

        if event_type in ("checkout.session.completed", "invoice.paid"):
            if user is not None:
                customer_id = data_obj.get("customer")
                if customer_id:
                    user.stripe_customer_id = str(customer_id)
                    user.gateway_customer_id = str(customer_id)

                mode = data_obj.get("mode")
                metadata = data_obj.get("metadata") or {}
                plan_id = metadata.get("plan_id")

                if mode == "subscription" or plan_id == "pro_recurring" or event_type == "invoice.paid":
                    user.plan_type = PlanType.RECURRING.value
                else:
                    user.plan_type = PlanType.ONE_TIME.value

                period_end = self._extract_period_end(
                    data_obj, default_days=settings.PLAN_SINGLE_PASS_DAYS
                )
                user.subscription_status = SubscriptionStatus.ACTIVE.value
                user.current_period_end = period_end
                user.grace_period_end = period_end + timedelta(days=settings.GRACE_PERIOD_DAYS)

                # Liberação instantânea para conta recém-criada via Landing Page
                if user.needs_password_setup:
                    onboarding_token = create_onboarding_token(
                        user_id=str(user.id),
                        email=user.email,
                    )
                    logger.info(
                        "[Billing] Onboarding token emitido para %s (acesso imediato pós-checkout).",
                        user.email,
                    )

                action = "subscription_activated"
            else:
                action = "user_not_found"

        elif event_type == "invoice.payment_failed":
            if user is not None:
                user.subscription_status = SubscriptionStatus.GRACE_PERIOD.value
                min_grace_end = now + timedelta(days=settings.GRACE_PERIOD_DAYS)
                if not user.grace_period_end or user.grace_period_end < min_grace_end:
                    user.grace_period_end = min_grace_end
                if not user.current_period_end or user.current_period_end > now:
                    user.current_period_end = now
                action = "entered_grace_period"
            else:
                action = "user_not_found"

        elif event_type == "customer.subscription.deleted":
            if user is not None:
                # Mantém acesso até o fim do período já pago + 3 dias de carência
                user.plan_type = PlanType.ONE_TIME.value
                if user.current_period_end and user.current_period_end > now:
                    user.grace_period_end = user.current_period_end + timedelta(
                        days=settings.GRACE_PERIOD_DAYS
                    )
                else:
                    user.subscription_status = SubscriptionStatus.CANCELED.value
                    if not user.grace_period_end or user.grace_period_end < now + timedelta(
                        days=settings.GRACE_PERIOD_DAYS
                    ):
                        user.grace_period_end = now + timedelta(days=settings.GRACE_PERIOD_DAYS)
                action = "subscription_canceled_keep_paid_period"
            else:
                action = "user_not_found"

        record = BillingWebhookEvent(
            event_id=event_id,
            provider=self.provider,
            event_type=event_type,
            user_id=user.id if user else None,
            status=action,
        )
        db.add(record)
        db.commit()
        if user:
            db.refresh(user)

        return {
            "received": True,
            "event_id": event_id,
            "event_type": event_type,
            "already_processed": False,
            "action": action,
            "user_id": user.id if user else None,
            "subscription_status": user.subscription_status if user else None,
            "onboarding_token": onboarding_token,
        }


billing_service = BillingService()
