from datetime import datetime, timedelta
import uuid
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session
from app.api.deps import PrincipalUser, VirtualHomeAdmin, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    TokenError,
    create_access_token,
    create_refresh_token,
    decode_jwt_token,
    evaluate_subscription,
    hash_password,
    verify_password,
)
from app.models.models import PlanType, SubscriptionStatus, User
from app.schemas.schemas import (
    RefreshTokenRequest,
    TokenResponse,
    UserLoginRequest,
    UserMeResponse,
    UserRegisterRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Auth & Subscription"])


def _build_user_me_response(user: PrincipalUser, db: Session, response: Response | None = None) -> UserMeResponse:
    sub_info = evaluate_subscription(user)

    if not isinstance(user, VirtualHomeAdmin) and sub_info["should_persist_status"]:
        user.subscription_status = sub_info["effective_status"]
        db.commit()
        db.refresh(user)

    if response is not None and sub_info["in_grace_period"]:
        response.headers["X-Subscription-Warning"] = "grace_period"

    return UserMeResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_superadmin=user.is_superadmin,
        subscription_status=SubscriptionStatus(sub_info["effective_status"]),
        plan_type=PlanType(user.plan_type),
        current_period_end=user.current_period_end,
        grace_period_end=user.grace_period_end,
        stripe_customer_id=user.stripe_customer_id,
        gateway_customer_id=user.gateway_customer_id,
        created_at=user.created_at,
        app_mode=settings.APP_MODE,
        days_remaining=sub_info["days_remaining"],
        grace_days_remaining=sub_info["grace_days_remaining"],
        in_grace_period=sub_info["in_grace_period"],
        is_subscription_valid=sub_info["is_valid"],
    )


def _issue_tokens_for_user(user: User, db: Session) -> TokenResponse:
    access_token = create_access_token(
        user_id=str(user.id),
        email=user.email,
        is_superadmin=user.is_superadmin,
    )
    refresh_token = create_refresh_token(
        user_id=str(user.id),
        email=user.email,
    )
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_me_response(user, db),
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastra novo assinante SaaS com trial automático de 3 dias + 3 dias de carência",
)
def register_user(
    payload: UserRegisterRequest,
    db: Session = Depends(get_db),
):
    """
    Registra um novo assinante (tenant) na plataforma:
    - subscription_status = 'trialing'
    - plan_type = 'trial'
    - current_period_end = now + 3 dias
    - grace_period_end = now + 6 dias (3 dias de trial + 3 dias de carência)
    """
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Já existe uma conta cadastrada com este e-mail.",
        )

    now = datetime.utcnow()
    trial_end = now + timedelta(days=settings.TRIAL_DAYS)
    grace_end = trial_end + timedelta(days=settings.GRACE_PERIOD_DAYS)

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        is_superadmin=False,
        subscription_status=SubscriptionStatus.TRIALING.value,
        plan_type=PlanType.TRIAL.value,
        current_period_end=trial_end,
        grace_period_end=grace_end,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return _issue_tokens_for_user(user, db)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Autentica assinante e retorna access_token e refresh_token JWT",
)
def login_user(
    payload: UserLoginRequest,
    db: Session = Depends(get_db),
):
    """Autentica um assinante via e-mail e senha, retornando tokens JWT e status da assinatura."""
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return _issue_tokens_for_user(user, db)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Renova o access_token utilizando um refresh_token válido",
)
def refresh_access_token(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
):
    try:
        decoded = decode_jwt_token(payload.refresh_token, expected_type="refresh")
        user_uuid = uuid.UUID(str(decoded["sub"]))
    except (TokenError, KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Refresh token inválido ou expirado: {exc}",
        )

    user = db.query(User).filter(User.id == user_uuid).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário não encontrado.",
        )

    return _issue_tokens_for_user(user, db)


@router.get(
    "/me",
    response_model=UserMeResponse,
    summary="Retorna dados do usuário autenticado, status da assinatura e dias restantes",
)
def get_me(
    response: Response,
    current_user: PrincipalUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna perfil do assinante, status atualizado da assinatura e dias restantes.
    Esta rota permanece liberada mesmo se a assinatura estiver expirada para permitir
    que o frontend exiba a tela de renovação/billing.
    """
    return _build_user_me_response(current_user, db, response=response)
