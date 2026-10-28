import base64
import io
import secrets
import qrcode
from qrcode.image.pil import PilImage
from app.core.config import settings


def generate_secure_token(length: int = 24) -> str:
    """Generates a cryptographically secure URL-safe random token."""
    return secrets.token_urlsafe(length)


def generate_qr_code_base64(data: str) -> str:
    """
    Generates a QR Code for the provided text/URL and returns it as a Base64-encoded PNG image data URI.
    """
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=4,
    )
    qr.add_data(data)
    qr.make(fit=True)

    img = qr.make_image(fill_color="black", back_color="white")
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    b64_str = base64.b64encode(buffer.getvalue()).decode("utf-8")
    return f"data:image/png;base64,{b64_str}"


def create_participant_access_payload(token: str, base_url: str | None = None) -> dict:
    """
    Generates the mobile access URL and corresponding QR Code base64 image for a participant.
    """
    mobile_url = base_url or settings.MOBILE_BASE_URL
    # Ensure parameter formatting
    separator = "&" if "?" in mobile_url else "?"
    full_url = f"{mobile_url}{separator}token={token}"

    qr_base64 = generate_qr_code_base64(full_url)

    return {
        "token": token,
        "mobile_url": full_url,
        "qr_code_base64": qr_base64,
    }
