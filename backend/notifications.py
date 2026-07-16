"""Twilio SMS + WhatsApp notifications for Soluciones 6G.

All sends are best-effort: if credentials are missing or Twilio errors,
we log the attempt to `notification_logs` and return delivered=False so
the caller flow is never blocked.
"""
import os
import logging
from datetime import datetime, timezone
from typing import Literal, Optional
import uuid

log = logging.getLogger("s6g.notify")

Channel = Literal["sms", "whatsapp", "both"]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    p = "".join(ch for ch in phone if ch.isdigit() or ch == "+")
    if not p:
        return None
    if not p.startswith("+"):
        # Assume Colombia if no country code
        p = "+57" + p.lstrip("0")
    return p


def _twilio_client():
    sid = os.environ.get("TWILIO_ACCOUNT_SID", "").strip()
    token = os.environ.get("TWILIO_AUTH_TOKEN", "").strip()
    if not sid or not token:
        return None
    try:
        from twilio.rest import Client
        return Client(sid, token)
    except Exception as e:
        log.warning(f"Twilio client init failed: {e}")
        return None


async def send_notification(
    db,
    to_phone: Optional[str],
    body: str,
    channel: Channel = "sms",
    context: Optional[dict] = None,
) -> dict:
    """Send SMS and/or WhatsApp via Twilio. Never raises."""
    phone = _normalize(to_phone)
    result: dict = {
        "id": str(uuid.uuid4()),
        "to": phone,
        "body": body,
        "channel": channel,
        "context": context or {},
        "sent_at": _now(),
        "sms": {"delivered": False, "sid": None, "reason": None},
        "whatsapp": {"delivered": False, "sid": None, "reason": None},
    }

    if not phone:
        reason = "Destinatario sin teléfono"
        result["sms"]["reason"] = reason
        result["whatsapp"]["reason"] = reason
        await db.notification_logs.insert_one(result.copy())
        return result

    client = _twilio_client()
    if not client:
        reason = "TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN no configurados"
        result["sms"]["reason"] = reason
        result["whatsapp"]["reason"] = reason
        await db.notification_logs.insert_one(result.copy())
        return result

    if channel in ("sms", "both"):
        sms_from = os.environ.get("TWILIO_SMS_FROM", "").strip()
        if not sms_from:
            result["sms"]["reason"] = "TWILIO_SMS_FROM no configurado"
        else:
            try:
                msg = client.messages.create(body=body, from_=sms_from, to=phone)
                result["sms"] = {"delivered": True, "sid": msg.sid, "reason": None}
            except Exception as e:
                result["sms"] = {"delivered": False, "sid": None, "reason": str(e)}

    if channel in ("whatsapp", "both"):
        wa_from = os.environ.get("TWILIO_WHATSAPP_FROM", "").strip()
        if not wa_from:
            result["whatsapp"]["reason"] = "TWILIO_WHATSAPP_FROM no configurado"
        else:
            if not wa_from.startswith("whatsapp:"):
                wa_from = f"whatsapp:{wa_from}"
            wa_to = f"whatsapp:{phone}"
            try:
                msg = client.messages.create(body=body, from_=wa_from, to=wa_to)
                result["whatsapp"] = {"delivered": True, "sid": msg.sid, "reason": None}
            except Exception as e:
                result["whatsapp"] = {"delivered": False, "sid": None, "reason": str(e)}

    await db.notification_logs.insert_one(result.copy())
    return result
