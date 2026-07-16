"""Claude Sonnet 4.5 integration for Soluciones 6G.

- Multi-turn admin assistant with business-context system prompt
- One-shot profitability analysis over KPIs / work orders / sales / expenses

Uses emergentintegrations.llm.chat with the Emergent Universal Key.
"""
import os
import logging
from typing import Optional
from datetime import datetime, timezone
import uuid

from emergentintegrations.llm.chat import LlmChat, UserMessage

log = logging.getLogger("s6g.ai")

MODEL_PROVIDER = "anthropic"
MODEL_NAME = "claude-sonnet-4-5-20250929"


def _key() -> str:
    return os.environ.get("EMERGENT_LLM_KEY", "").strip()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


ASSISTANT_SYSTEM = """Eres el asistente de negocios de "Soluciones 6G", una empresa colombiana de servicios de infraestructura y mantenimiento.

Tu rol es ayudar al ADMINISTRADOR a entender rápidamente su operación y finanzas. Responde SIEMPRE en español, tono profesional pero cercano, breve y accionable (usa bullets y montos en COP).

Puedes ver estos datos del negocio en cada consulta (te los pasa el sistema como CONTEXTO):
- KPIs del mes (ventas, gastos, flujo de caja, facturación, órdenes abiertas/cerradas)
- Últimas órdenes de trabajo con estado, horas y costos
- Últimas ventas, gastos y facturas
- Lista de clientes y técnicos

Reglas:
1. Si preguntan algo que NO está en el contexto o requiere datos externos, dilo claramente y sugiere qué registrar en la app.
2. Redondea montos grandes (ej. "$28,0 M COP" en vez de "$28.000.000").
3. Si detectas riesgos (flujo negativo, OT retrasadas, facturas vencidas), señálalos con ⚠️.
4. Nunca inventes órdenes, clientes o cifras.
5. Cierra con 1 recomendación cuando aplique.
"""


ANALYZER_SYSTEM = """Eres un analista financiero para Soluciones 6G. Recibes datos operativos y produces un informe breve en Markdown con:

1. **Resumen ejecutivo** (2-3 líneas)
2. **KPIs clave** (bullets con montos y variación cualitativa)
3. **Rentabilidad por tipo de servicio** (infraestructura vs mantenimiento)
4. **Rentabilidad por proyecto/cliente** (top 3 con margen o alerta)
5. **Alertas** (⚠️ márgenes bajos, sobrecostos, facturas por cobrar significativas)
6. **Recomendaciones accionables** (máx 3 bullets)

Reglas:
- Todo en español, montos en COP con formato $X.XXX.XXX.
- Sé conciso, no repitas datos. No inventes cifras.
- Si faltan datos para una sección, dilo brevemente.
"""


def _build_business_context(kpi: dict, wos: list, sales: list, expenses: list,
                            clients: list, invoices: list) -> str:
    def money(v):
        try:
            return f"${int(v):,}".replace(",", ".")
        except Exception:
            return "$0"

    lines = [
        "=== CONTEXTO DE NEGOCIO (mes actual) ===",
        f"Ventas: {money(kpi.get('sales', 0))} COP",
        f"Gastos: {money(kpi.get('expenses', 0))} COP",
        f"Flujo de caja: {money(kpi.get('cash_flow', 0))} COP",
        f"Facturación total: {money(kpi.get('invoiced', 0))} COP (pagado {money(kpi.get('paid', 0))}, pendiente {money(kpi.get('pending', 0))})",
        f"OT abiertas: {kpi.get('work_orders_open', 0)} | OT cerradas: {kpi.get('work_orders_closed', 0)}",
        "",
        f"Clientes registrados ({len(clients)}):",
    ]
    for c in clients[:20]:
        lines.append(f"  - [{c.get('id','')[:6]}] {c.get('name')} ({c.get('nit') or 's/n'})")

    lines.append("")
    lines.append(f"Órdenes de trabajo recientes ({len(wos)}):")
    for w in wos[:20]:
        client_name = next((c["name"] for c in clients if c["id"] == w.get("client_id")), "s/n")
        labor = (w.get("actual_hours", 0) or 0) * (w.get("labor_cost_per_hour", 0) or 0)
        res_cost = sum(r.get("total_cost", 0) for r in (w.get("resources") or []))
        lines.append(
            f"  - [{w.get('id','')[:6]}] {w.get('title')} | {w.get('service_type')} | {w.get('status')} "
            f"| cliente={client_name} | horas={w.get('actual_hours',0)}/{w.get('estimated_hours',0)} "
            f"| costo_mo={money(labor)} | costo_recursos={money(res_cost)}"
        )

    lines.append("")
    lines.append(f"Ventas recientes ({len(sales)}):")
    for s in sales[:15]:
        lines.append(f"  - {s.get('date','')[:10]} {s.get('description','')} — {money(s.get('amount',0))}")

    lines.append("")
    lines.append(f"Gastos recientes ({len(expenses)}):")
    for e in expenses[:15]:
        lines.append(f"  - {e.get('date','')[:10]} [{e.get('category')}] {e.get('description','')} — {money(e.get('amount',0))}")

    lines.append("")
    lines.append(f"Facturas ({len(invoices)}):")
    for i in invoices[:15]:
        lines.append(f"  - {i.get('invoice_number')} | {i.get('status')} | {money(i.get('amount',0))}")

    return "\n".join(lines)


async def build_context_from_db(db) -> str:
    """Snapshot business context for the current month."""
    now = datetime.now(timezone.utc)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()

    sales = await db.sales.find({"date": {"$gte": start}}, {"_id": 0}).sort("date", -1).to_list(50)
    expenses = await db.expenses.find({"date": {"$gte": start}}, {"_id": 0}).sort("date", -1).to_list(50)
    invoices = await db.invoices.find({}, {"_id": 0}).sort("issue_date", -1).to_list(50)
    wos = await db.work_orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(30)
    clients = await db.clients.find({}, {"_id": 0}).to_list(50)

    total_sales = sum(s.get("amount", 0) for s in sales)
    total_expenses = sum(e.get("amount", 0) for e in expenses)
    total_invoiced = sum(i.get("amount", 0) for i in invoices)
    paid = sum(i.get("amount", 0) for i in invoices if i.get("status") == "pagada")
    wo_open = sum(1 for w in wos if w.get("status") in ("asignada", "en_ejecucion"))
    wo_closed = sum(1 for w in wos if w.get("status") in ("cerrada", "aprobada"))

    kpi = {
        "sales": total_sales,
        "expenses": total_expenses,
        "cash_flow": total_sales - total_expenses,
        "invoiced": total_invoiced,
        "paid": paid,
        "pending": total_invoiced - paid,
        "work_orders_open": wo_open,
        "work_orders_closed": wo_closed,
    }
    return _build_business_context(kpi, wos, sales, expenses, clients, invoices)


async def chat_send(db, user_id: str, session_id: str, user_text: str) -> dict:
    """Send a message in a persistent multi-turn session. Returns assistant reply."""
    key = _key()
    if not key:
        return {"ok": False, "reason": "EMERGENT_LLM_KEY no configurada", "reply": None}

    # Load history from Mongo and replay it by constructing a fresh LlmChat
    # (LlmChat has its own in-memory history — we drive it from our DB)
    history = await db.ai_messages.find(
        {"session_id": session_id, "user_id": user_id},
        {"_id": 0},
    ).sort("created_at", 1).to_list(1000)

    context = await build_context_from_db(db)
    system = ASSISTANT_SYSTEM + "\n\n" + context

    chat = LlmChat(
        api_key=key,
        session_id=session_id,
        system_message=system,
    ).with_model(MODEL_PROVIDER, MODEL_NAME)

    # Replay prior turns so the model has context. We replay by calling
    # send_message for each historical user turn WITHOUT re-persisting — but
    # the library only takes a UserMessage and appends internally. Instead of
    # replaying (which would double-call the API), we rely on the same session_id
    # returning fresh reasoning each turn; the system prompt already carries
    # the full business snapshot. We DO include the last few turns as text.
    if history:
        recap_lines = ["\n\n=== HISTORIAL DE CONVERSACIÓN PREVIA ===\n"]
        for h in history[-10:]:
            role = "USER" if h.get("role") == "user" else "ASSISTANT"
            recap_lines.append(f"{role}: {h.get('content','')}")
        chat = LlmChat(
            api_key=key,
            session_id=session_id,
            system_message=system + "\n".join(recap_lines),
        ).with_model(MODEL_PROVIDER, MODEL_NAME)

    try:
        reply_text = await chat.send_message(UserMessage(text=user_text))
    except Exception as e:
        log.exception("Claude chat error")
        return {"ok": False, "reason": str(e), "reply": None}

    # Persist both turns
    now = _now()
    await db.ai_messages.insert_many([
        {"id": str(uuid.uuid4()), "session_id": session_id, "user_id": user_id,
         "role": "user", "content": user_text, "created_at": now},
        {"id": str(uuid.uuid4()), "session_id": session_id, "user_id": user_id,
         "role": "assistant", "content": reply_text, "created_at": _now()},
    ])
    return {"ok": True, "reply": reply_text}


async def profitability_analysis(db) -> dict:
    key = _key()
    if not key:
        return {"ok": False, "reason": "EMERGENT_LLM_KEY no configurada", "report": None}
    context = await build_context_from_db(db)
    chat = LlmChat(
        api_key=key,
        session_id=f"analyze-{uuid.uuid4()}",
        system_message=ANALYZER_SYSTEM,
    ).with_model(MODEL_PROVIDER, MODEL_NAME)
    prompt = (
        "Analiza la rentabilidad del negocio con base en los datos a continuación. "
        "Genera el informe según la estructura Markdown solicitada.\n\n" + context
    )
    try:
        report = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        log.exception("Claude analyze error")
        return {"ok": False, "reason": str(e), "report": None}
    return {"ok": True, "report": report, "generated_at": _now()}


async def list_sessions(db, user_id: str) -> list:
    """Return distinct sessions with last message preview."""
    pipe = [
        {"$match": {"user_id": user_id}},
        {"$sort": {"created_at": -1}},
        {"$group": {
            "_id": "$session_id",
            "last": {"$first": "$content"},
            "last_role": {"$first": "$role"},
            "updated_at": {"$first": "$created_at"},
            "count": {"$sum": 1},
        }},
        {"$sort": {"updated_at": -1}},
        {"$limit": 20},
    ]
    out = []
    async for row in db.ai_messages.aggregate(pipe):
        out.append({
            "session_id": row["_id"],
            "last_message": row["last"],
            "last_role": row["last_role"],
            "updated_at": row["updated_at"],
            "count": row["count"],
        })
    return out


async def get_session_messages(db, user_id: str, session_id: str) -> list:
    return await db.ai_messages.find(
        {"user_id": user_id, "session_id": session_id},
        {"_id": 0},
    ).sort("created_at", 1).to_list(2000)
