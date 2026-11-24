import base64
import hashlib
import hmac
import json
import math
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from app.core.config import settings
from app.models.models import SubscriptionStatus

try:
    from argon2 import PasswordHasher
    from argon2.exceptions import VerifyMismatchError

    _argon2_hasher = PasswordHasher()
except ImportError:  # pragma: no cover
    _argon2_hasher = None
    VerifyMismatchError = Exception

try:
    import jwt as pyjwt
except ImportError:  # pragma: no cover
    pyjwt = None


class TokenError(Exception):
    """Erro levantado quando um JWT é inválido, corrompido ou expirado."""


# ==========================================
# Hashing de Senhas (Argon2id com fallback PBKDF2)
# ==========================================
def hash_password(plain_password: str) -> str:
    if _argon2_hasher is not None:
        return _argon2_hasher.hash(plain_password)

    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 260000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not hashed_password:
        return False

    if hashed_password.startswith("$argon2") and _argon2_hasher is not None:
        try:
            return _argon2_hasher.verify(hashed_password, plain_password)
        except Exception:
            return False

    if hashed_password.startswith("pbkdf2_sha256$"):
        try:
            _, salt, expected_hex = hashed_password.split("$", 2)
            dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 260000)
            return hmac.compare_digest(dk.hex(), expected_hex)
        except Exception:
            return False

    return False


# ==========================================
# JWT HS256 (PyJWT com fallback nativo RFC 7519)
# ==========================================
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _encode_jwt(payload: Dict[str, Any]) -> str:
    if pyjwt is not None:
        return pyjwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(settings.JWT_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_jwt_token(token: str, expected_type: Optional[str] = None) -> Dict[str, Any]:
    if not token:
        raise TokenError("Token JWT ausente.")

    if pyjwt is not None:
        try:
            payload = pyjwt.decode(
                token,
                settings.JWT_SECRET_KEY,
                algorithms=[settings.JWT_ALGORITHM],
            )
        except Exception as exc:
            raise TokenError(f"Token JWT inválido ou expirado: {exc}") from exc
    else:
        try:
            parts = token.split(".")
            if len(parts) != 3:
                raise TokenError("Formato JWT inválido.")
            header_b64, payload_b64, sig_b64 = parts
            signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
            expected_sig = hmac.new(
                settings.JWT_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256
            ).digest()
            actual_sig = _b64url_decode(sig_b64)
            if not hmac.compare_digest(expected_sig, actual_sig):
                raise TokenError("Assinatura JWT inválida.")
            payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        except TokenError:
            raise
        except Exception as exc:
            raise TokenError(f"Token JWT corrompido: {exc}") from exc

        exp = payload.get("exp")
        if exp is None or datetime.now(timezone.utc).timestamp() > float(exp):
            raise TokenError("Token JWT expirado.")

    if expected_type and payload.get("type") != expected_type:
        raise TokenError(f"Tipo de token inválido. Esperado '{expected_type}'.")

    return payload


def create_access_token(
    user_id: str,
    email: str,
    is_superadmin: bool = False,
    expires_minutes: Optional[int] = None,
) -> str:
    now = datetime.now(timezone.utc)
    ttl = expires_minutes if expires_minutes is not None else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    exp = now + timedelta(minutes=ttl)
    payload = {
        "sub": str(user_id),
        "email": email,
        "is_superadmin": bool(is_superadmin),
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return _encode_jwt(payload)


def create_refresh_token(
    user_id: str,
    email: str,
    expires_days: Optional[int] = None,
) -> str:
    now = datetime.now(timezone.utc)
    ttl = expires_days if expires_days is not None else settings.REFRESH_TOKEN_EXPIRE_DAYS
    exp = now + timedelta(days=ttl)
    payload = {
        "sub": str(user_id),
        "email": email,
        "type": "refresh",
        "jti": secrets.token_hex(12),
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return _encode_jwt(payload)


def create_onboarding_token(
    user_id: str,
    email: str,
    expires_hours: int = 24,
) -> str:
    """
    Token JWT de uso imediato pós-checkout para usuários criados via Landing Page:
    permite login automático e definição de senha definitiva.
    """
    now = datetime.now(timezone.utc)
    exp = now + timedelta(hours=expires_hours)
    payload = {
        "sub": str(user_id),
        "email": email,
        "type": "onboarding",
        "jti": secrets.token_hex(12),
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return _encode_jwt(payload)


# ==========================================
# Cálculo de Assinatura, Trial e Carência
# ==========================================
def _to_naive_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def evaluate_subscription(user: Any, now: Optional[datetime] = None) -> Dict[str, Any]:
    """
    Avalia o estado efetivo da assinatura de um usuário SaaS:
    - now <= current_period_end: mantém 'trialing' ou 'active' (acesso total)
    - current_period_end < now <= grace_period_end: 'grace_period' (acesso permitido com aviso)
    - now > grace_period_end: 'expired' (acesso bloqueado -> HTTP 402)
    """
    ref_now = _to_naive_utc(now) or datetime.utcnow()

    if getattr(user, "is_superadmin", False) or getattr(user, "is_virtual_home_admin", False):
        return {
            "effective_status": SubscriptionStatus.ACTIVE.value,
            "days_remaining": 9999,
            "grace_days_remaining": 0,
            "in_grace_period": False,
            "is_valid": True,
            "should_persist_status": False,
        }

    period_end = _to_naive_utc(getattr(user, "current_period_end", None))
    grace_end = _to_naive_utc(getattr(user, "grace_period_end", None))
    current_status = getattr(user, "subscription_status", SubscriptionStatus.EXPIRED.value)

    if period_end and not grace_end:
        grace_end = period_end + timedelta(days=settings.GRACE_PERIOD_DAYS)

    # Assinatura cancelada após fim do período
    if current_status == SubscriptionStatus.CANCELED.value and (not period_end or ref_now > period_end):
        return {
            "effective_status": SubscriptionStatus.CANCELED.value,
            "days_remaining": 0,
            "grace_days_remaining": 0,
            "in_grace_period": False,
            "is_valid": False,
            "should_persist_status": False,
        }

    if period_end and ref_now <= period_end:
        seconds_left = (period_end - ref_now).total_seconds()
        days_remaining = max(0, math.ceil(seconds_left / 86400))
        effective = (
            SubscriptionStatus.TRIALING.value
            if current_status == SubscriptionStatus.TRIALING.value
            else SubscriptionStatus.ACTIVE.value
        )
        return {
            "effective_status": effective,
            "days_remaining": days_remaining,
            "grace_days_remaining": settings.GRACE_PERIOD_DAYS,
            "in_grace_period": False,
            "is_valid": True,
            "should_persist_status": current_status != effective,
        }

    if period_end and grace_end and period_end < ref_now <= grace_end:
        grace_seconds_left = (grace_end - ref_now).total_seconds()
        grace_days_remaining = max(0, math.ceil(grace_seconds_left / 86400))
        return {
            "effective_status": SubscriptionStatus.GRACE_PERIOD.value,
            "days_remaining": 0,
            "grace_days_remaining": grace_days_remaining,
            "in_grace_period": True,
            "is_valid": True,
            "should_persist_status": current_status != SubscriptionStatus.GRACE_PERIOD.value,
        }

    return {
        "effective_status": SubscriptionStatus.EXPIRED.value,
        "days_remaining": 0,
        "grace_days_remaining": 0,
        "in_grace_period": False,
        "is_valid": False,
        "should_persist_status": current_status != SubscriptionStatus.EXPIRED.value,
    }
