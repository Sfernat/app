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
- KPIs del **mes actual, mes anterior, año en curso (YTD) y año anterior** con variaciones porcentuales
- Facturación acumulada, pagado y por cobrar
- Órdenes de trabajo (abiertas y cerradas)
- Clientes, proyectos con presupuestos
- Ventas y gastos detallados del mes actual
- Facturas emitidas

Puedes hacer **comparativas históricas** (ej. "las ventas de este mes vs mes anterior", "cómo va el año vs el pasado", "qué proyecto ha consumido más presupuesto").

Reglas:
1. Si preguntan algo que NO está en el contexto o requiere datos externos, dilo claramente y sugiere qué registrar en la app.
2. Redondea montos grandes (ej. "$28,0 M COP" en vez de "$28.000.000").
3. Si detectas riesgos (flujo negativo, OT retrasadas, facturas vencidas, sobrecosto vs presupuesto), señálalos con ⚠️.
4. Cuando compares periodos, muestra la variación % explícita.
5. Nunca inventes órdenes, clientes o cifras.
6. Cierra con 1 recomendación cuando aplique.
"""


ANALYZER_SYSTEM = """Eres un analista financiero para Soluciones 6G. Recibes datos operativos e históricos y produces un informe ejecutivo en Markdown con:

1. **Resumen ejecutivo** (2-3 líneas)
2. **KPIs del periodo** (bullets con montos y variación % vs periodo anterior)
3. **Comparativa histórica** (mes actual vs mes anterior, YTD vs año anterior)
4. **Rentabilidad por tipo de servicio** (infraestructura vs mantenimiento)
5. **Rentabilidad por proyecto/cliente** (top 3 con margen, sobrecostos vs presupuesto)
6. **Alertas** (⚠️ márgenes bajos, sobrecostos, facturas por cobrar significativas, tendencias negativas)
7. **Recomendaciones accionables** (máx 3 bullets)

Reglas:
- Todo en español, montos en COP con formato $X.XXX.XXX o notación M (millones).
- Sé conciso, no repitas datos. No inventes cifras.
- Muestra siempre la variación % en las comparativas.
- Si faltan datos históricos, dilo brevemente.
"""


def _report_html(report_md: str) -> str:
    """Convert the Markdown report to standalone printable HTML."""
    import html as _html
    lines = report_md.split("\n")
    out = []
    in_list = False
    for raw in lines:
        line = raw.rstrip()
        if not line.strip():
            if in_list:
                out.append("</ul>")
                in_list = False
            out.append("")
            continue
        # Headings
        if line.startswith("### "):
            if in_list:
                out.append("</ul>"); in_list = False
            out.append(f"<h3>{_inline(line[4:])}</h3>")
            continue
        if line.startswith("## "):
            if in_list:
                out.append("</ul>"); in_list = False
            out.append(f"<h2>{_inline(line[3:])}</h2>")
            continue
        if line.startswith("# "):
            if in_list:
                out.append("</ul>"); in_list = False
            out.append(f"<h1>{_inline(line[2:])}</h1>")
            continue
        if line.strip().startswith(("- ", "* ")):
            if not in_list:
                out.append("<ul>"); in_list = True
            out.append(f"<li>{_inline(line.strip()[2:])}</li>")
            continue
        if line.strip().startswith("---"):
            if in_list:
                out.append("</ul>"); in_list = False
            out.append("<hr/>")
            continue
        if in_list:
            out.append("</ul>"); in_list = False
        out.append(f"<p>{_inline(line)}</p>")
    if in_list:
        out.append("</ul>")
    body = "\n".join(out)
    generated = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return f"""<!doctype html>
<html><head><meta charset="utf-8"/>
<title>Soluciones 6G - Análisis de rentabilidad</title>
<style>
  @page {{ size: A4; margin: 24mm 18mm; }}
  * {{ box-sizing: border-box; }}
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; color:#1C1F23; line-height:1.55; font-size:11pt; }}
  header {{ border-bottom:3px solid #BA4A34; padding-bottom:12px; margin-bottom:18px; }}
  header .brand {{ color:#BA4A34; font-weight:800; font-size:18pt; letter-spacing:-0.3px; }}
  header .sub {{ color:#6B7280; font-size:9pt; margin-top:2px; }}
  h1 {{ color:#BA4A34; font-size:16pt; margin:18px 0 8px; }}
  h2 {{ color:#BA4A34; font-size:13pt; margin:16px 0 6px; border-bottom:1px solid #E5E7EB; padding-bottom:4px; }}
  h3 {{ color:#3A4149; font-size:11pt; margin:12px 0 4px; }}
  p {{ margin:6px 0; }}
  ul {{ margin:4px 0 4px 18px; padding:0; }}
  li {{ margin:2px 0; }}
  strong {{ color:#1C1F23; }}
  hr {{ border:none; border-top:1px solid #E5E7EB; margin:12px 0; }}
  footer {{ margin-top:24px; padding-top:12px; border-top:1px solid #E5E7EB; color:#9CA3AF; font-size:8.5pt; }}
</style></head><body>
  <header>
    <div class="brand">Soluciones 6G — Análisis de rentabilidad</div>
    <div class="sub">Generado por Claude Sonnet 4.5 · {generated}</div>
  </header>
  {body}
  <footer>Este informe fue generado automáticamente con IA a partir de los datos operativos de la app. Verificar antes de tomar decisiones estratégicas.</footer>
</body></html>"""


def _inline(s: str) -> str:
    import re, html as _html
    s = _html.escape(s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    return s


def _build_business_context(*_args, **_kwargs) -> str:
    """Deprecated legacy helper (kept for backward-compat)."""
    return ""


async def build_context_from_db(db) -> str:
    """Snapshot business context including historical periods for comparison."""
    now = datetime.now(timezone.utc)

    def month_range(year: int, month: int):
        start = datetime(year, month, 1, tzinfo=timezone.utc)
        if month == 12:
            end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
        else:
            end = datetime(year, month + 1, 1, tzinfo=timezone.utc)
        return start.isoformat(), end.isoformat()

    # Current month
    cm_start, _ = month_range(now.year, now.month)
    # Previous month
    prev_year = now.year if now.month > 1 else now.year - 1
    prev_month = now.month - 1 if now.month > 1 else 12
    pm_start, pm_end = month_range(prev_year, prev_month)
    # Year-to-date
    ytd_start = datetime(now.year, 1, 1, tzinfo=timezone.utc).isoformat()
    # Previous year
    py_start = datetime(now.year - 1, 1, 1, tzinfo=timezone.utc).isoformat()
    py_end = datetime(now.year, 1, 1, tzinfo=timezone.utc).isoformat()

    async def totals(collection, field: str, start: str, end: Optional[str] = None):
        q: dict = {field: {"$gte": start}}
        if end:
            q[field]["$lt"] = end
        docs = await collection.find(q, {"_id": 0}).to_list(5000)
        return sum(d.get("amount", 0) for d in docs), docs

    cm_sales, sales_cm = await totals(db.sales, "date", cm_start)
    cm_exp, exp_cm = await totals(db.expenses, "date", cm_start)
    pm_sales, _ = await totals(db.sales, "date", pm_start, pm_end)
    pm_exp, _ = await totals(db.expenses, "date", pm_start, pm_end)
    ytd_sales, _ = await totals(db.sales, "date", ytd_start)
    ytd_exp, _ = await totals(db.expenses, "date", ytd_start)
    py_sales, _ = await totals(db.sales, "date", py_start, py_end)
    py_exp, _ = await totals(db.expenses, "date", py_start, py_end)

    invoices = await db.invoices.find({}, {"_id": 0}).sort("issue_date", -1).to_list(50)
    wos = await db.work_orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(40)
    clients = await db.clients.find({}, {"_id": 0}).to_list(50)
    projects = await db.projects.find({}, {"_id": 0}).to_list(50)

    total_invoiced = sum(i.get("amount", 0) for i in invoices)
    paid = sum(i.get("amount", 0) for i in invoices if i.get("status") == "pagada")
    wo_open = sum(1 for w in wos if w.get("status") in ("asignada", "en_ejecucion"))
    wo_closed = sum(1 for w in wos if w.get("status") in ("cerrada", "aprobada"))

    def money(v):
        try:
            return f"${int(v):,}".replace(",", ".")
        except Exception:
            return "$0"

    def var_pct(cur, prev):
        if not prev:
            return "n/d"
        pct = (cur - prev) / prev * 100
        sign = "+" if pct >= 0 else ""
        return f"{sign}{pct:.1f}%"

    lines = [
        "=== CONTEXTO DE NEGOCIO ===",
        "",
        f"** Mes actual ({now.strftime('%Y-%m')}) **",
        f"  Ventas: {money(cm_sales)} COP",
        f"  Gastos: {money(cm_exp)} COP",
        f"  Flujo de caja: {money(cm_sales - cm_exp)} COP",
        "",
        f"** Mes anterior ({prev_year}-{prev_month:02d}) **",
        f"  Ventas: {money(pm_sales)} COP  (variación vs mes actual: {var_pct(cm_sales, pm_sales)})",
        f"  Gastos: {money(pm_exp)} COP  (variación: {var_pct(cm_exp, pm_exp)})",
        f"  Flujo de caja: {money(pm_sales - pm_exp)} COP",
        "",
        f"** Año en curso ({now.year} YTD) **",
        f"  Ventas: {money(ytd_sales)} COP",
        f"  Gastos: {money(ytd_exp)} COP",
        f"  Flujo de caja: {money(ytd_sales - ytd_exp)} COP",
        "",
        f"** Año anterior ({now.year - 1}) **",
        f"  Ventas: {money(py_sales)} COP  (variación YTD: {var_pct(ytd_sales, py_sales)})",
        f"  Gastos: {money(py_exp)} COP",
        f"  Flujo de caja: {money(py_sales - py_exp)} COP",
        "",
        f"** Facturación acumulada **",
        f"  Total facturado: {money(total_invoiced)} COP",
        f"  Pagado: {money(paid)} COP",
        f"  Por cobrar: {money(total_invoiced - paid)} COP",
        "",
        f"** OT **",
        f"  Abiertas: {wo_open}  |  Cerradas: {wo_closed}",
        "",
    ]

    lines.append(f"** Clientes ({len(clients)}) **")
    for c in clients[:20]:
        lines.append(f"  - [{c.get('id','')[:6]}] {c.get('name')} ({c.get('nit') or 's/n'})")

    lines.append("")
    lines.append(f"** Proyectos ({len(projects)}) **")
    for p in projects[:20]:
        cname = next((c["name"] for c in clients if c["id"] == p.get("client_id")), "s/n")
        lines.append(f"  - [{p.get('id','')[:6]}] {p.get('name')} | {p.get('type')} | cliente={cname} | presupuesto={money(p.get('budget',0))}")

    lines.append("")
    lines.append(f"** Órdenes de trabajo ({len(wos)}) **")
    for w in wos[:25]:
        cname = next((c["name"] for c in clients if c["id"] == w.get("client_id")), "s/n")
        labor = (w.get("actual_hours", 0) or 0) * (w.get("labor_cost_per_hour", 0) or 0)
        res_cost = sum(r.get("total_cost", 0) for r in (w.get("resources") or []))
        lines.append(
            f"  - [{w.get('id','')[:6]}] {w.get('title')} | {w.get('service_type')} | {w.get('status')} "
            f"| cliente={cname} | horas={w.get('actual_hours',0)}/{w.get('estimated_hours',0)} "
            f"| costo_mo={money(labor)} | costo_recursos={money(res_cost)}"
        )

    lines.append("")
    lines.append(f"** Ventas del mes actual ({len(sales_cm)}) **")
    for s in sales_cm[:20]:
        lines.append(f"  - {s.get('date','')[:10]} {s.get('description','')} — {money(s.get('amount',0))}")

    lines.append("")
    lines.append(f"** Gastos del mes actual ({len(exp_cm)}) **")
    for e in exp_cm[:20]:
        lines.append(f"  - {e.get('date','')[:10]} [{e.get('category')}] {e.get('description','')} — {money(e.get('amount',0))}")

    lines.append("")
    lines.append(f"** Facturas ({len(invoices)}) **")
    for i in invoices[:20]:
        lines.append(f"  - {i.get('invoice_number')} | {i.get('status')} | {money(i.get('amount',0))}")

    return "\n".join(lines)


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
        return {"ok": False, "reason": "EMERGENT_LLM_KEY no configurada", "report": None, "html": None}
    context = await build_context_from_db(db)
    chat = LlmChat(
        api_key=key,
        session_id=f"analyze-{uuid.uuid4()}",
        system_message=ANALYZER_SYSTEM,
    ).with_model(MODEL_PROVIDER, MODEL_NAME)
    prompt = (
        "Analiza la rentabilidad del negocio con base en los datos a continuación. "
        "Incluye comparativas históricas y variaciones porcentuales. "
        "Genera el informe según la estructura Markdown solicitada.\n\n" + context
    )
    try:
        report = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        log.exception("Claude analyze error")
        return {"ok": False, "reason": str(e), "report": None, "html": None}
    return {
        "ok": True,
        "report": report,
        "html": _report_html(report),
        "generated_at": _now(),
    }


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
