from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.api.deps import (
    PrincipalUser,
    VirtualHomeAdmin,
    get_current_user,
    get_optional_current_user,
)
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    BillingPlansResponse,
    CreateCheckoutRequest,
    CreateCheckoutResponse,
    CustomerPortalRequest,
    CustomerPortalResponse,
    WebhookProcessResponse,
)
from app.services.billing_service import billing_service

router = APIRouter(prefix="/api/billing", tags=["Billing & Checkout"])


@router.get(
    "/plans",
    response_model=BillingPlansResponse,
    summary="Lista os planos disponíveis (trial, single_pass, pro_recurring), benefícios e política de carência",
)
def get_billing_plans():
    """Rota pública para Landing Page e tela de renovação/upgrade."""
    return billing_service.get_plans()


@router.post(
    "/create-checkout",
    response_model=CreateCheckoutResponse,
    summary="Cria sessão de checkout hospedada (pagamento único ou assinatura recorrente)",
)
def create_checkout(
    payload: CreateCheckoutRequest,
    db: Session = Depends(get_db),
    current_user: Optional[PrincipalUser] = Depends(get_optional_current_user),
):
    """
    Cria uma sessão de checkout hospedada no gateway configurado:
    - `single_pass`: `mode='payment'` (acesso avulso de 30 dias sem renovação automática).
    - `pro_recurring`: `mode='subscription'` (assinatura mensal recorrente).
    Aceita usuário já autenticado (via JWT) ou comprador direto pela Landing Page (via `user_email`).
    """
    saas_user = current_user if isinstance(current_user, User) else None
    result = billing_service.create_checkout_session(
        db=db,
        plan_id=payload.plan_id,
        current_user=saas_user,
        user_email=payload.user_email,
        full_name=payload.full_name,
        success_url=payload.success_url,
        cancel_url=payload.cancel_url,
    )
    return CreateCheckoutResponse(**result)


@router.post(
    "/customer-portal",
    response_model=CustomerPortalResponse,
    summary="Gera link para o portal do assinante (cartão, faturas e cancelamento)",
)
def create_customer_portal(
    payload: Optional[CustomerPortalRequest] = None,
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(get_current_user),
):
    """
    Gera sessão no portal de autoatendimento do gateway.
    Permanece acessível mesmo em `grace_period` ou `expired` para que o usuário
    atualize o cartão, baixe faturas ou gerencie a assinatura.
    """
    if isinstance(current_user, VirtualHomeAdmin):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Portal de faturamento disponível apenas para contas no modo SaaS.",
        )

    result = billing_service.create_customer_portal_session(
        db=db,
        user=current_user,
        return_url=payload.return_url if payload else None,
    )
    return CustomerPortalResponse(**result)


@router.post(
    "/webhook",
    response_model=WebhookProcessResponse,
    summary="Recebe e processa webhooks do gateway de pagamento com validação criptográfica e idempotência",
)
async def billing_webhook(
    request: Request,
    stripe_signature: Optional[str] = Header(None, alias="Stripe-Signature"),
    db: Session = Depends(get_db),
):
    """
    Endpoint de webhook para liberação instantânea pós-pagamento:
    - Valida assinatura criptográfica (`Stripe-Signature`).
    - Garante idempotência por `event.id` na tabela `billing_webhook_events`.
    - Trata `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed` e `customer.subscription.deleted`.
    """
    payload_bytes = await request.body()
    event = billing_service.verify_and_parse_webhook(
        payload_bytes=payload_bytes,
        signature_header=stripe_signature,
    )
    result = billing_service.process_webhook_event(db=db, event=event)
    return WebhookProcessResponse(**result)
