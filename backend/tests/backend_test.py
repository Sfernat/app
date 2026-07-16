"""Backend tests for Soluciones 6G API."""
import os
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") if os.environ.get("EXPO_PUBLIC_BACKEND_URL") else None
if not BASE_URL:
    # fallback to frontend .env
    from pathlib import Path
    for line in Path("/app/frontend/.env").read_text().splitlines():
        if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().strip('"').rstrip("/")

CREDS = {
    "admin": ("admin@soluciones6g.com", "admin123"),
    "tecnico": ("tecnico@soluciones6g.com", "tecnico123"),
    "cliente": ("cliente@soluciones6g.com", "cliente123"),
}

session = requests.Session()
session.headers.update({"Content-Type": "application/json"})


def login(role):
    email, pw = CREDS[role]
    r = session.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw}, timeout=30)
    assert r.status_code == 200, f"login {role} failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and "user" in data
    assert data["user"]["role"] == role
    return data["token"], data["user"]


@pytest.fixture(scope="module")
def admin_tok():
    tok, _ = login("admin")
    return tok


@pytest.fixture(scope="module")
def tec_ctx():
    tok, u = login("tecnico")
    return tok, u


@pytest.fixture(scope="module")
def cli_ctx():
    tok, u = login("cliente")
    return tok, u


def H(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# -------- Auth --------
def test_login_admin():
    login("admin")


def test_login_tecnico():
    login("tecnico")


def test_login_cliente():
    login("cliente")


def test_login_bad():
    r = session.post(f"{BASE_URL}/api/auth/login", json={"email": "admin@soluciones6g.com", "password": "wrong"})
    assert r.status_code == 401


# -------- Dashboard KPIs --------
def test_kpis_mes(admin_tok):
    r = session.get(f"{BASE_URL}/api/dashboard/kpis?period=mes", headers=H(admin_tok))
    assert r.status_code == 200
    d = r.json()
    for k in ["sales", "expenses", "cash_flow", "invoiced", "paid", "pending"]:
        assert k in d
    assert d["cash_flow"] == d["sales"] - d["expenses"]


def test_kpis_hoy_anio(admin_tok):
    for p in ["hoy", "anio"]:
        r = session.get(f"{BASE_URL}/api/dashboard/kpis?period={p}", headers=H(admin_tok))
        assert r.status_code == 200
        assert r.json()["period"] == p


# -------- Role guards --------
def test_expenses_forbidden_for_cliente(cli_ctx):
    tok, _ = cli_ctx
    r = session.get(f"{BASE_URL}/api/expenses", headers=H(tok))
    assert r.status_code == 403


def test_expenses_ok_for_admin(admin_tok):
    r = session.get(f"{BASE_URL}/api/expenses", headers=H(admin_tok))
    assert r.status_code == 200
    assert isinstance(r.json(), list)


# -------- Work Order lifecycle --------
def test_work_order_lifecycle(admin_tok, tec_ctx):
    tec_tok, tec_u = tec_ctx
    # get a client
    r = session.get(f"{BASE_URL}/api/clients", headers=H(admin_tok))
    assert r.status_code == 200
    clients = r.json()
    assert len(clients) > 0
    client_id = clients[0]["id"]

    # create WO assigned to tecnico
    payload = {
        "client_id": client_id,
        "title": "TEST_WO lifecycle",
        "description": "test",
        "service_type": "mantenimiento",
        "assigned_to": tec_u["id"],
        "estimated_hours": 2,
        "labor_cost_per_hour": 20000,
    }
    r = session.post(f"{BASE_URL}/api/work-orders", json=payload, headers=H(admin_tok))
    assert r.status_code == 200, r.text
    wo = r.json()
    wo_id = wo["id"]
    assert wo["status"] == "asignada"

    # start
    r = session.post(f"{BASE_URL}/api/work-orders/{wo_id}/start", headers=H(tec_tok))
    assert r.status_code == 200

    # verify status
    r = session.get(f"{BASE_URL}/api/work-orders/{wo_id}", headers=H(tec_tok))
    assert r.status_code == 200
    assert r.json()["status"] == "en_ejecucion"

    # add activity with base64 photo
    b64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    r = session.post(f"{BASE_URL}/api/work-orders/{wo_id}/activities",
                     json={"description": "activity1", "photos": [b64], "hours": 1.5},
                     headers=H(tec_tok))
    assert r.status_code == 200
    assert r.json()["hours"] == 1.5

    # add resource -> auto expense
    r = session.post(f"{BASE_URL}/api/work-orders/{wo_id}/resources",
                     json={"kind": "material", "name": "Tornillos", "quantity": 10, "unit_cost": 500},
                     headers=H(tec_tok))
    assert r.status_code == 200
    assert r.json()["total_cost"] == 5000

    # verify wo has hours + resource
    r = session.get(f"{BASE_URL}/api/work-orders/{wo_id}", headers=H(tec_tok))
    d = r.json()
    assert d["actual_hours"] == 1.5
    assert len(d["activities"]) == 1
    assert len(d["resources"]) == 1

    # close
    r = session.post(f"{BASE_URL}/api/work-orders/{wo_id}/close",
                     json={"final_notes": "done", "client_signature": "Ana Torres", "client_approved": True},
                     headers=H(tec_tok))
    assert r.status_code == 200
    d = r.json()
    assert d["ok"] is True
    assert d["labor_cost"] == 1.5 * 20000

    # verify aprobada
    r = session.get(f"{BASE_URL}/api/work-orders/{wo_id}", headers=H(tec_tok))
    assert r.json()["status"] == "aprobada"


# -------- Reports fallback --------
def test_report_send_fallback(admin_tok):
    r = session.post(f"{BASE_URL}/api/reports/daily/send?to_email=test@example.com", headers=H(admin_tok))
    assert r.status_code == 200
    d = r.json()
    assert d["delivered"] is False
    assert "preview_html" in d
    assert "Soluciones 6G" in d["preview_html"]


# -------- Seed idempotent --------
def test_seed_idempotent():
    r = session.post(f"{BASE_URL}/api/seed")
    assert r.status_code == 200
    d = r.json()
    assert d["ok"] is True
    assert d["seeded"] is False  # already seeded


# -------- Cliente service request --------
def test_cliente_creates_request(cli_ctx, admin_tok):
    tok, u = cli_ctx
    r = session.get(f"{BASE_URL}/api/clients", headers=H(admin_tok))
    client_id = r.json()[0]["id"]
    r = session.post(f"{BASE_URL}/api/service-requests",
                     json={"client_id": client_id, "title": "TEST_req", "description": "please help",
                           "priority": "media", "service_type": "mantenimiento"},
                     headers=H(tok))
    assert r.status_code == 200
    assert r.json()["status"] == "solicitada"
