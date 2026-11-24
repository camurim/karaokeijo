from dataclasses import dataclass
from datetime import datetime
import secrets
import uuid
from typing import Optional, Union
from fastapi import Depends, Header, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.security import TokenError, decode_jwt_token, evaluate_subscription
from app.models.models import Participant, PlanType, SubscriptionStatus, User


@dataclass
class VirtualHomeAdmin:
    """Usuário virtual usado exclusivamente quando APP_MODE == 'home'."""

    id: Optional[uuid.UUID] = None
    email: str = "home_admin@local"
    full_name: str = "home_admin"
    is_superadmin: bool = True
    subscription_status: str = SubscriptionStatus.ACTIVE.value
    plan_type: str = PlanType.ONE_TIME.value
    current_period_end: Optional[datetime] = None
    grace_period_end: Optional[datetime] = None
    stripe_customer_id: Optional[str] = None
    gateway_customer_id: Optional[str] = None
    created_at: Optional[datetime] = None
    is_virtual_home_admin: bool = True


HOME_ADMIN_USER = VirtualHomeAdmin()
PrincipalUser = Union[User, VirtualHomeAdmin]


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def get_tenant_owner_id(user: Optional[PrincipalUser]) -> Optional[uuid.UUID]:
    """Retorna o UUID do tenant no modo SaaS ou None no modo Home."""
    if user is None or getattr(user, "is_virtual_home_admin", False):
        return None
    return user.id


def get_current_user(
    authorization: Optional[str] = Header(None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> PrincipalUser:
    """
    Resolve o usuário autenticado:
    - Modo 'home': retorna o usuário virtual padrão 'home_admin' (sem exigir JWT).
    - Modo 'saas': exige JWT Bearer válido e retorna o registro User do banco.
    """
    if settings.is_home_mode:
        return HOME_ADMIN_USER

    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de autenticação Bearer não fornecido.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_jwt_token(token, expected_type="access")
        user_uuid = uuid.UUID(str(payload["sub"]))
    except (TokenError, KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Credenciais inválidas ou token expirado: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_uuid).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário não encontrado para o token fornecido.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


def get_optional_current_user(
    authorization: Optional[str] = Header(None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> Optional[PrincipalUser]:
    """Resolve o usuário se JWT fornecido (ou HOME_ADMIN_USER no modo home), sem falhar se anônimo."""
    if settings.is_home_mode:
        return HOME_ADMIN_USER

    token = _extract_bearer_token(authorization)
    if not token:
        return None

    try:
        payload = decode_jwt_token(token, expected_type="access")
        user_uuid = uuid.UUID(str(payload["sub"]))
        return db.query(User).filter(User.id == user_uuid).first()
    except Exception:
        return None


def require_active_subscription(
    request: Request,
    response: Response,
    x_home_pin: Optional[str] = Header(None, alias="X-Home-Pin"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> PrincipalUser:
    """
    Dependency central de proteção e assinatura (Modo Home e Modo SaaS):
    - APP_MODE == 'home':
      * Utiliza usuário virtual padrão ('home_admin').
      * Exige header 'X-Home-Pin' igual a HOME_MODE_SECRET_PIN nas rotas '/api/admin/*'.
    - APP_MODE == 'saas':
      * Valida JWT do usuário.
      * Se now <= current_period_end ('trialing' ou 'active') -> acesso total.
      * Se current_period_end < now <= grace_period_end -> atualiza status para 'grace_period',
        injeta header 'X-Subscription-Warning: grace_period' e libera acesso.
      * Se now > grace_period_end -> atualiza status para 'expired' e retorna HTTP 402 Payment Required.
    """
    if settings.is_home_mode:
        if request.url.path.startswith("/api/admin"):
            configured_pin = (settings.HOME_MODE_SECRET_PIN or "").strip()
            if not configured_pin:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="HOME_MODE_SECRET_PIN não configurado no servidor. Defina o PIN no arquivo .env para proteger o painel administrativo.",
                )
            if not x_home_pin or not secrets.compare_digest(x_home_pin.strip(), configured_pin):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="PIN administrativo inválido ou ausente. Informe o header 'X-Home-Pin'.",
                )
        return HOME_ADMIN_USER

    # Modo SaaS: valida JWT e ciclo de assinatura
    user = get_current_user(authorization=authorization, db=db)
    if isinstance(user, VirtualHomeAdmin) or user.is_superadmin:
        return user

    sub_info = evaluate_subscription(user)

    if sub_info["should_persist_status"]:
        user.subscription_status = sub_info["effective_status"]
        db.commit()
        db.refresh(user)

    if sub_info["in_grace_period"]:
        response.headers["X-Subscription-Warning"] = "grace_period"
        return user

    if not sub_info["is_valid"]:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "code": "subscription_expired",
                "message": "Sua assinatura ou período de teste expirou. Renove seu plano para continuar utilizando o painel administrativo, sessões e uploads.",
                "subscription_status": user.subscription_status,
                "current_period_end": user.current_period_end.isoformat() if user.current_period_end else None,
                "grace_period_end": user.grace_period_end.isoformat() if user.grace_period_end else None,
            },
        )

    return user


def get_current_participant(
    x_participant_token: Optional[str] = Header(None, alias="X-Participant-Token"),
    token: Optional[str] = Query(None, description="Token de acesso do participante"),
    db: Session = Depends(get_db),
) -> Participant:
    """
    Resolves the active participant from the provided token (via header or query parameter).
    """
    auth_token = x_participant_token or token
    if not auth_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de identificação do participante não fornecido. Escaneie o QR Code ou informe o token.",
        )

    participant = (
        db.query(Participant)
        .filter(
            (Participant.token == auth_token) | (Participant.session_id == auth_token)
        )
        .first()
    )

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Participante não encontrado para o token fornecido.",
        )

    if not participant.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Este participante está inativo na sessão.",
        )

    return participant
