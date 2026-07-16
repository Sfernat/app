"""Soluciones 6G - Backend API
FastAPI + MongoDB + JWT auth + SendGrid email reports.
"""
from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt

from notifications import send_notification
from ai import (
    chat_send as ai_chat_send,
    profitability_analysis,
    list_sessions as ai_list_sessions,
    get_session_messages as ai_get_session_messages,
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# --- Config ---
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ.get("JWT_SECRET", "soluciones6g-dev-secret-change-me")
JWT_ALG = "HS256"
JWT_TTL_HOURS = 24 * 7

SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "no-reply@soluciones6g.com")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Soluciones 6G API")
api = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("s6g")


# --- Helpers ---
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def make_id() -> str:
    return str(uuid.uuid4())


def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_TTL_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def get_current_user(
    cred: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    if not cred:
        raise HTTPException(status_code=401, detail="Missing token")
    try:
        payload = jwt.decode(cred.credentials, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def require_role(*roles: str):
    async def _guard(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Forbidden")
        return user
    return _guard


# --- Models ---
Role = Literal["admin", "tecnico", "cliente"]
WOStatus = Literal["solicitada", "asignada", "en_ejecucion", "cerrada", "aprobada"]


class UserIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: Role = "cliente"
    phone: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str
    phone: Optional[str] = None
    created_at: str


class ClientIn(BaseModel):
    name: str
    contact_email: Optional[EmailStr] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    nit: Optional[str] = None


class ProjectIn(BaseModel):
    name: str
    client_id: str
    type: Literal["infraestructura", "mantenimiento"]
    description: Optional[str] = None
    budget: float = 0


class ServiceRequestIn(BaseModel):
    client_id: str
    project_id: Optional[str] = None
    title: str
    description: str
    priority: Literal["baja", "media", "alta"] = "media"
    service_type: Literal["infraestructura", "mantenimiento"]


class WorkOrderIn(BaseModel):
    request_id: Optional[str] = None
    client_id: str
    project_id: Optional[str] = None
    title: str
    description: str
    service_type: Literal["infraestructura", "mantenimiento"]
    assigned_to: str  # tecnico user id
    scheduled_date: Optional[str] = None
    estimated_hours: float = 1
    labor_cost_per_hour: float = 25000  # COP


class ActivityIn(BaseModel):
    description: str
    photos: List[str] = []  # base64 strings
    hours: float = 0


class ResourceIn(BaseModel):
    kind: Literal["material", "repuesto", "tercerizado"]
    name: str
    quantity: float = 1
    unit_cost: float = 0
    supplier: Optional[str] = None


class CloseOrderIn(BaseModel):
    final_notes: str
    client_signature: str  # base64 image or typed name
    client_approved: bool = True


class ExpenseIn(BaseModel):
    work_order_id: Optional[str] = None
    project_id: Optional[str] = None
    category: Literal["material", "repuesto", "tercerizado", "mano_obra", "otro"]
    description: str
    amount: float
    date: Optional[str] = None


class SaleIn(BaseModel):
    work_order_id: Optional[str] = None
    client_id: str
    project_id: Optional[str] = None
    description: str
    amount: float
    date: Optional[str] = None


class InvoiceIn(BaseModel):
    sale_id: Optional[str] = None
    client_id: str
    invoice_number: str
    amount: float
    status: Literal["emitida", "pagada", "vencida"] = "emitida"
    issue_date: Optional[str] = None
    due_date: Optional[str] = None


# --- Auth routes ---
@api.post("/auth/register", response_model=UserOut)
async def register(payload: UserIn):
    if await db.users.find_one({"email": payload.email.lower()}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "id": make_id(),
        "email": payload.email.lower(),
        "password": hash_pw(payload.password),
        "name": payload.name,
        "role": payload.role,
        "phone": payload.phone,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    user.pop("password")
    user.pop("_id", None)
    return user


@api.post("/auth/login")
async def login(payload: LoginIn):
    u = await db.users.find_one({"email": payload.email.lower()})
    if not u or not verify_pw(payload.password, u["password"]):
        raise HTTPException(status_code=401, detail="Credenciales inválidas")
    token = make_token(u["id"], u["role"])
    u.pop("password")
    u.pop("_id", None)
    return {"token": token, "user": u}


@api.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return user


# --- Users ---
@api.get("/users")
async def list_users(role: Optional[str] = None, user: dict = Depends(require_role("admin"))):
    q = {"role": role} if role else {}
    users = await db.users.find(q, {"_id": 0, "password": 0}).to_list(500)
    return users


# --- Clients ---
@api.post("/clients")
async def create_client(payload: ClientIn, user: dict = Depends(require_role("admin"))):
    doc = {"id": make_id(), **payload.dict(), "created_at": now_iso()}
    await db.clients.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/clients")
async def list_clients(user: dict = Depends(get_current_user)):
    return await db.clients.find({}, {"_id": 0}).to_list(500)


# --- Projects ---
@api.post("/projects")
async def create_project(payload: ProjectIn, user: dict = Depends(require_role("admin"))):
    doc = {"id": make_id(), **payload.dict(), "created_at": now_iso(), "status": "activo"}
    await db.projects.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/projects")
async def list_projects(user: dict = Depends(get_current_user)):
    return await db.projects.find({}, {"_id": 0}).to_list(500)


# --- Service Requests (from clients) ---
@api.post("/service-requests")
async def create_request(payload: ServiceRequestIn, user: dict = Depends(get_current_user)):
    doc = {
        "id": make_id(),
        **payload.dict(),
        "requested_by": user["id"],
        "status": "solicitada",
        "created_at": now_iso(),
    }
    await db.service_requests.insert_one(doc)
    doc.pop("_id", None)

    # Notify admins (SMS + WhatsApp) about the new request
    admin_phone = os.environ.get("ADMIN_NOTIFY_PHONE", "").strip()
    if admin_phone:
        body = (
            f"[Soluciones 6G] Nueva solicitud de {user['name']}: "
            f"{payload.title} ({payload.service_type}, prioridad {payload.priority})."
        )
        await send_notification(db, admin_phone, body, channel="both",
                                context={"event": "service_request_created", "request_id": doc["id"]})
    return doc


@api.get("/service-requests")
async def list_requests(user: dict = Depends(get_current_user)):
    q = {}
    if user["role"] == "cliente":
        q = {"requested_by": user["id"]}
    return await db.service_requests.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


# --- Work Orders ---
@api.post("/work-orders")
async def create_wo(payload: WorkOrderIn, user: dict = Depends(require_role("admin"))):
    doc = {
        "id": make_id(),
        **payload.dict(),
        "status": "asignada",
        "activities": [],
        "resources": [],
        "actual_hours": 0.0,
        "started_at": None,
        "closed_at": None,
        "final_notes": None,
        "client_signature": None,
        "client_approved": False,
        "created_by": user["id"],
        "created_at": now_iso(),
    }
    await db.work_orders.insert_one(doc)
    if payload.request_id:
        await db.service_requests.update_one(
            {"id": payload.request_id}, {"$set": {"status": "asignada"}}
        )
    doc.pop("_id", None)

    # Notify: client (SMS+WhatsApp) about assignment, and tecnico (SMS) about new job
    client_doc = await db.clients.find_one({"id": payload.client_id}, {"_id": 0})
    tecnico = await db.users.find_one({"id": payload.assigned_to}, {"_id": 0, "password": 0})

    if client_doc and client_doc.get("phone"):
        body_c = (
            f"[Soluciones 6G] Hola {client_doc.get('name','')}, tu orden '{payload.title}' "
            f"fue asignada al técnico {tecnico['name'] if tecnico else ''}. Nos contactaremos pronto."
        )
        await send_notification(db, client_doc["phone"], body_c, channel="both",
                                context={"event": "wo_assigned_client", "wo_id": doc["id"]})

    if tecnico and tecnico.get("phone"):
        body_t = (
            f"[Soluciones 6G] Nueva OT asignada: '{payload.title}' "
            f"({payload.service_type}). Est. {payload.estimated_hours}h. Revisa la app."
        )
        await send_notification(db, tecnico["phone"], body_t, channel="sms",
                                context={"event": "wo_assigned_tecnico", "wo_id": doc["id"]})

    return doc


@api.get("/work-orders")
async def list_wo(status_f: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {}
    if user["role"] == "tecnico":
        q["assigned_to"] = user["id"]
    elif user["role"] == "cliente":
        q["client_id"] = user["id"]
    if status_f:
        q["status"] = status_f
    return await db.work_orders.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/work-orders/{wo_id}")
async def get_wo(wo_id: str, user: dict = Depends(get_current_user)):
    wo = await db.work_orders.find_one({"id": wo_id}, {"_id": 0})
    if not wo:
        raise HTTPException(404, "Not found")
    return wo


@api.post("/work-orders/{wo_id}/start")
async def start_wo(wo_id: str, user: dict = Depends(require_role("tecnico", "admin"))):
    r = await db.work_orders.update_one(
        {"id": wo_id},
        {"$set": {"status": "en_ejecucion", "started_at": now_iso()}},
    )
    if r.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


@api.post("/work-orders/{wo_id}/activities")
async def add_activity(
    wo_id: str, payload: ActivityIn, user: dict = Depends(require_role("tecnico", "admin"))
):
    activity = {
        "id": make_id(),
        **payload.dict(),
        "created_by": user["id"],
        "created_at": now_iso(),
    }
    r = await db.work_orders.update_one(
        {"id": wo_id},
        {"$push": {"activities": activity}, "$inc": {"actual_hours": payload.hours}},
    )
    if r.matched_count == 0:
        raise HTTPException(404, "Not found")
    return activity


@api.post("/work-orders/{wo_id}/resources")
async def add_resource(
    wo_id: str, payload: ResourceIn, user: dict = Depends(require_role("tecnico", "admin"))
):
    resource = {
        "id": make_id(),
        **payload.dict(),
        "total_cost": payload.quantity * payload.unit_cost,
        "created_at": now_iso(),
    }
    r = await db.work_orders.update_one(
        {"id": wo_id}, {"$push": {"resources": resource}}
    )
    if r.matched_count == 0:
        raise HTTPException(404, "Not found")
    # auto-create expense
    await db.expenses.insert_one(
        {
            "id": make_id(),
            "work_order_id": wo_id,
            "project_id": None,
            "category": payload.kind,
            "description": f"{payload.name} x{payload.quantity}",
            "amount": resource["total_cost"],
            "date": now_iso(),
            "created_at": now_iso(),
        }
    )
    return resource


@api.post("/work-orders/{wo_id}/close")
async def close_wo(
    wo_id: str, payload: CloseOrderIn, user: dict = Depends(require_role("tecnico", "admin"))
):
    wo = await db.work_orders.find_one({"id": wo_id}, {"_id": 0})
    if not wo:
        raise HTTPException(404, "Not found")
    labor_cost = wo["actual_hours"] * wo.get("labor_cost_per_hour", 0)
    await db.work_orders.update_one(
        {"id": wo_id},
        {
            "$set": {
                "status": "cerrada" if not payload.client_approved else "aprobada",
                "closed_at": now_iso(),
                "final_notes": payload.final_notes,
                "client_signature": payload.client_signature,
                "client_approved": payload.client_approved,
                "labor_cost": labor_cost,
            }
        },
    )
    # Register labor expense
    await db.expenses.insert_one(
        {
            "id": make_id(),
            "work_order_id": wo_id,
            "project_id": wo.get("project_id"),
            "category": "mano_obra",
            "description": f"Mano de obra {wo['title']} ({wo['actual_hours']}h)",
            "amount": labor_cost,
            "date": now_iso(),
            "created_at": now_iso(),
        }
    )
    return {"ok": True, "labor_cost": labor_cost}


# --- Expenses / Sales / Invoices ---
@api.post("/expenses")
async def create_expense(payload: ExpenseIn, user: dict = Depends(require_role("admin"))):
    doc = {"id": make_id(), **payload.dict(), "date": payload.date or now_iso(), "created_at": now_iso()}
    await db.expenses.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/expenses")
async def list_expenses(user: dict = Depends(require_role("admin"))):
    return await db.expenses.find({}, {"_id": 0}).sort("date", -1).to_list(1000)


@api.post("/sales")
async def create_sale(payload: SaleIn, user: dict = Depends(require_role("admin"))):
    doc = {"id": make_id(), **payload.dict(), "date": payload.date or now_iso(), "created_at": now_iso()}
    await db.sales.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/sales")
async def list_sales(user: dict = Depends(require_role("admin"))):
    return await db.sales.find({}, {"_id": 0}).sort("date", -1).to_list(1000)


@api.post("/invoices")
async def create_invoice(payload: InvoiceIn, user: dict = Depends(require_role("admin"))):
    doc = {
        "id": make_id(),
        **payload.dict(),
        "issue_date": payload.issue_date or now_iso(),
        "created_at": now_iso(),
    }
    await db.invoices.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/invoices")
async def list_invoices(user: dict = Depends(require_role("admin"))):
    return await db.invoices.find({}, {"_id": 0}).sort("issue_date", -1).to_list(1000)


# --- Dashboard / Cash flow ---
@api.get("/dashboard/kpis")
async def kpis(period: str = "mes", user: dict = Depends(require_role("admin"))):
    now = datetime.now(timezone.utc)
    if period == "hoy":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "anio":
        start = now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    start_iso = start.isoformat()

    sales = await db.sales.find({"date": {"$gte": start_iso}}, {"_id": 0}).to_list(5000)
    expenses = await db.expenses.find({"date": {"$gte": start_iso}}, {"_id": 0}).to_list(5000)
    invoices = await db.invoices.find({"issue_date": {"$gte": start_iso}}, {"_id": 0}).to_list(5000)

    total_sales = sum(s["amount"] for s in sales)
    total_expenses = sum(e["amount"] for e in expenses)
    total_invoiced = sum(i["amount"] for i in invoices)
    paid = sum(i["amount"] for i in invoices if i.get("status") == "pagada")

    wo_open = await db.work_orders.count_documents({"status": {"$in": ["asignada", "en_ejecucion"]}})
    wo_closed = await db.work_orders.count_documents({"status": {"$in": ["cerrada", "aprobada"]}})

    return {
        "period": period,
        "sales": total_sales,
        "expenses": total_expenses,
        "cash_flow": total_sales - total_expenses,
        "invoiced": total_invoiced,
        "paid": paid,
        "pending": total_invoiced - paid,
        "work_orders_open": wo_open,
        "work_orders_closed": wo_closed,
    }


# --- Daily email report ---
def build_report_html(kpi: dict, wos: list, sales: list, expenses: list) -> str:
    def fmt(v):
        return f"${v:,.0f} COP"
    rows_wo = "".join(
        f"<tr><td>{w['title']}</td><td>{w['status']}</td><td>{w['actual_hours']}h</td></tr>"
        for w in wos[:10]
    ) or "<tr><td colspan='3'>Sin órdenes</td></tr>"
    return f"""
    <html><body style="font-family:Arial,sans-serif;color:#1C1F23;">
      <h2 style="color:#BA4A34;">Soluciones 6G - Reporte Diario</h2>
      <p>Fecha: {datetime.now(timezone.utc).strftime('%Y-%m-%d')}</p>
      <h3>KPIs del mes</h3>
      <ul>
        <li>Ventas: <b>{fmt(kpi['sales'])}</b></li>
        <li>Gastos: <b>{fmt(kpi['expenses'])}</b></li>
        <li>Flujo de caja: <b>{fmt(kpi['cash_flow'])}</b></li>
        <li>Facturación: <b>{fmt(kpi['invoiced'])}</b></li>
        <li>OTs abiertas: <b>{kpi['work_orders_open']}</b></li>
        <li>OTs cerradas: <b>{kpi['work_orders_closed']}</b></li>
      </ul>
      <h3>Órdenes de trabajo recientes</h3>
      <table border="1" cellpadding="6" cellspacing="0"><tr><th>Título</th><th>Estado</th><th>Horas</th></tr>{rows_wo}</table>
    </body></html>
    """


@api.post("/reports/daily/send")
async def send_daily(to_email: EmailStr, user: dict = Depends(require_role("admin"))):
    kpi = await kpis("mes", user)
    wos = await db.work_orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(20)
    sales = await db.sales.find({}, {"_id": 0}).sort("date", -1).to_list(20)
    expenses = await db.expenses.find({}, {"_id": 0}).sort("date", -1).to_list(20)
    html = build_report_html(kpi, wos, sales, expenses)

    if not SENDGRID_API_KEY:
        # Log mode when key not configured
        await db.report_logs.insert_one(
            {"id": make_id(), "to": to_email, "sent_at": now_iso(), "delivered": False,
             "reason": "SENDGRID_API_KEY not configured", "kpi": kpi}
        )
        return {"ok": False, "delivered": False, "reason": "SENDGRID_API_KEY no configurada", "preview_html": html}

    try:
        from sendgrid import SendGridAPIClient
        from sendgrid.helpers.mail import Mail
        msg = Mail(
            from_email=SENDER_EMAIL,
            to_emails=to_email,
            subject=f"Soluciones 6G - Reporte {datetime.now(timezone.utc).strftime('%Y-%m-%d')}",
            html_content=html,
        )
        sg = SendGridAPIClient(SENDGRID_API_KEY)
        resp = sg.send(msg)
        delivered = resp.status_code in (200, 202)
    except Exception as e:
        log.exception("SendGrid error")
        delivered = False
        return {"ok": False, "delivered": False, "reason": str(e)}

    await db.report_logs.insert_one(
        {"id": make_id(), "to": to_email, "sent_at": now_iso(), "delivered": delivered, "kpi": kpi}
    )
    return {"ok": True, "delivered": delivered}


@api.get("/reports/daily/preview")
async def preview_daily(user: dict = Depends(require_role("admin"))):
    kpi = await kpis("mes", user)
    wos = await db.work_orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(20)
    sales = await db.sales.find({}, {"_id": 0}).sort("date", -1).to_list(20)
    expenses = await db.expenses.find({}, {"_id": 0}).sort("date", -1).to_list(20)
    return {"html": build_report_html(kpi, wos, sales, expenses), "kpi": kpi}


# --- Seed ---
class NotifyIn(BaseModel):
    to_phone: Optional[str] = None
    to_user_id: Optional[str] = None
    to_client_id: Optional[str] = None
    message: str
    channel: Literal["sms", "whatsapp", "both"] = "both"


@api.post("/notifications/send")
async def notifications_send(payload: NotifyIn, user: dict = Depends(require_role("admin"))):
    phone = payload.to_phone
    if not phone and payload.to_user_id:
        u = await db.users.find_one({"id": payload.to_user_id}, {"_id": 0, "phone": 1})
        phone = (u or {}).get("phone")
    if not phone and payload.to_client_id:
        c = await db.clients.find_one({"id": payload.to_client_id}, {"_id": 0, "phone": 1})
        phone = (c or {}).get("phone")
    if not phone:
        raise HTTPException(400, "Sin teléfono destino")
    res = await send_notification(
        db, phone, payload.message, channel=payload.channel,
        context={"event": "manual", "sent_by": user["id"]},
    )
    res.pop("_id", None)
    return res


@api.get("/notifications/logs")
async def notifications_logs(user: dict = Depends(require_role("admin"))):
    logs = await db.notification_logs.find({}, {"_id": 0}).sort("sent_at", -1).to_list(200)
    return logs


@api.get("/notifications/status")
async def notifications_status(user: dict = Depends(require_role("admin"))):
    sid = bool(os.environ.get("TWILIO_ACCOUNT_SID", "").strip())
    tok = bool(os.environ.get("TWILIO_AUTH_TOKEN", "").strip())
    sms_from = bool(os.environ.get("TWILIO_SMS_FROM", "").strip())
    wa_from = bool(os.environ.get("TWILIO_WHATSAPP_FROM", "").strip())
    admin_phone = bool(os.environ.get("ADMIN_NOTIFY_PHONE", "").strip())
    return {
        "configured": sid and tok and (sms_from or wa_from),
        "account_sid": sid,
        "auth_token": tok,
        "sms_from": sms_from,
        "whatsapp_from": wa_from,
        "admin_notify_phone": admin_phone,
    }


# --- AI (Claude Sonnet 4.5) ---
class AiChatIn(BaseModel):
    session_id: Optional[str] = None
    message: str


@api.post("/ai/chat")
async def ai_chat(payload: AiChatIn, user: dict = Depends(require_role("admin"))):
    sid = payload.session_id or f"admin-{user['id']}-default"
    if not payload.message.strip():
        raise HTTPException(400, "Mensaje vacío")
    res = await ai_chat_send(db, user["id"], sid, payload.message.strip())
    return {"session_id": sid, **res}


@api.get("/ai/sessions")
async def ai_sessions(user: dict = Depends(require_role("admin"))):
    return await ai_list_sessions(db, user["id"])


@api.get("/ai/sessions/{session_id}")
async def ai_session_history(session_id: str, user: dict = Depends(require_role("admin"))):
    return await ai_get_session_messages(db, user["id"], session_id)


@api.post("/ai/sessions/new")
async def ai_new_session(user: dict = Depends(require_role("admin"))):
    return {"session_id": f"admin-{user['id']}-{uuid.uuid4().hex[:8]}"}


@api.post("/ai/analyze/profitability")
async def ai_analyze_profitability(user: dict = Depends(require_role("admin"))):
    return await profitability_analysis(db)


@api.get("/ai/status")
async def ai_status(user: dict = Depends(require_role("admin"))):
    return {
        "configured": bool(os.environ.get("EMERGENT_LLM_KEY", "").strip()),
        "model": "claude-sonnet-4-5-20250929",
        "provider": "anthropic",
    }


# --- Seed ---
@api.post("/seed")
async def seed():
    """Idempotent seed with demo data."""
    if await db.users.find_one({"email": "admin@soluciones6g.com"}):
        return {"ok": True, "seeded": False, "message": "Already seeded"}

    admin_id = make_id()
    tec_id = make_id()
    cli_id = make_id()
    now = now_iso()

    await db.users.insert_many([
        {"id": admin_id, "email": "admin@soluciones6g.com", "password": hash_pw("admin123"),
         "name": "Admin Principal", "role": "admin", "phone": "+57 300 000 0000", "created_at": now},
        {"id": tec_id, "email": "tecnico@soluciones6g.com", "password": hash_pw("tecnico123"),
         "name": "Carlos Ramírez", "role": "tecnico", "phone": "+57 311 111 1111", "created_at": now},
        {"id": cli_id, "email": "cliente@soluciones6g.com", "password": hash_pw("cliente123"),
         "name": "Ana Torres", "role": "cliente", "phone": "+57 320 000 0000", "created_at": now},
    ])

    client1 = {"id": make_id(), "name": "Constructora Andina S.A.S", "contact_email": "contacto@andina.co",
               "phone": "+57 601 234 5678", "address": "Cra 45 #10-20, Bogotá", "nit": "900123456-1", "created_at": now}
    client2 = {"id": make_id(), "name": "Torres del Norte", "contact_email": "admin@torresnorte.co",
               "phone": "+57 601 999 8888", "address": "Cll 100 #15-30, Medellín", "nit": "901234567-8", "created_at": now}
    await db.clients.insert_many([client1, client2])

    proj1 = {"id": make_id(), "name": "Ampliación Red Fibra Óptica", "client_id": client1["id"],
             "type": "infraestructura", "description": "Despliegue de 12km de fibra",
             "budget": 85000000, "status": "activo", "created_at": now}
    proj2 = {"id": make_id(), "name": "Mantenimiento HVAC Torre A", "client_id": client2["id"],
             "type": "mantenimiento", "description": "Mantenimiento trimestral aires acondicionados",
             "budget": 12000000, "status": "activo", "created_at": now}
    await db.projects.insert_many([proj1, proj2])

    wo1 = {
        "id": make_id(), "request_id": None, "client_id": client1["id"], "project_id": proj1["id"],
        "title": "Instalación torre 3 - sector B", "description": "Montaje e instalación de antena",
        "service_type": "infraestructura", "assigned_to": tec_id, "scheduled_date": now,
        "estimated_hours": 8, "labor_cost_per_hour": 35000, "status": "asignada",
        "activities": [], "resources": [], "actual_hours": 0, "started_at": None,
        "closed_at": None, "final_notes": None, "client_signature": None, "client_approved": False,
        "created_by": admin_id, "created_at": now,
    }
    wo2 = {
        "id": make_id(), "request_id": None, "client_id": client2["id"], "project_id": proj2["id"],
        "title": "Revisión chiller principal", "description": "Diagnóstico y limpieza de filtros",
        "service_type": "mantenimiento", "assigned_to": tec_id, "scheduled_date": now,
        "estimated_hours": 4, "labor_cost_per_hour": 30000, "status": "en_ejecucion",
        "activities": [], "resources": [], "actual_hours": 2, "started_at": now,
        "closed_at": None, "final_notes": None, "client_signature": None, "client_approved": False,
        "created_by": admin_id, "created_at": now,
    }
    await db.work_orders.insert_many([wo1, wo2])

    await db.sales.insert_many([
        {"id": make_id(), "work_order_id": None, "client_id": client1["id"], "project_id": proj1["id"],
         "description": "Anticipo proyecto fibra", "amount": 25000000, "date": now, "created_at": now},
        {"id": make_id(), "work_order_id": None, "client_id": client2["id"], "project_id": proj2["id"],
         "description": "Contrato mantenimiento Q1", "amount": 3000000, "date": now, "created_at": now},
    ])
    await db.expenses.insert_many([
        {"id": make_id(), "work_order_id": None, "project_id": proj1["id"], "category": "material",
         "description": "Cable de fibra 6km", "amount": 8500000, "date": now, "created_at": now},
        {"id": make_id(), "work_order_id": None, "project_id": proj2["id"], "category": "repuesto",
         "description": "Filtros HVAC", "amount": 450000, "date": now, "created_at": now},
    ])
    await db.invoices.insert_many([
        {"id": make_id(), "sale_id": None, "client_id": client1["id"], "invoice_number": "F-0001",
         "amount": 25000000, "status": "pagada", "issue_date": now, "due_date": now, "created_at": now},
        {"id": make_id(), "sale_id": None, "client_id": client2["id"], "invoice_number": "F-0002",
         "amount": 3000000, "status": "emitida", "issue_date": now, "due_date": now, "created_at": now},
    ])
    return {"ok": True, "seeded": True}


# --- Root ---
@api.get("/")
async def root():
    return {"service": "Soluciones 6G API", "version": "1.0"}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_start():
    log.info("Soluciones 6G API started")
    # Auto-seed on first boot
    try:
        await seed()
    except Exception as e:
        log.warning(f"Seed skipped: {e}")


@app.on_event("shutdown")
async def on_stop():
    client.close()
