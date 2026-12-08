import asyncio
import os
import tempfile
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.ml.predict import predict_berth_release
from app.services.optimization_service import optimize_jit_arrival
from app.services.simulation_service import SCENARIO_CATALOG, run_digital_twin_simulation
from app.utils.geo import compute_cpa_tcpa, haversine_nm
from app.utils.seed import seed_initial_data
from app.utils.security import (
    create_access_token,
    create_password_reset_token,
    hash_password,
    verify_password,
    verify_password_reset_token,
)


class ASGISyncClient:
    """Lightweight synchronous wrapper over httpx.ASGITransport avoiding Starlette BlockingPortal deadlocks."""

    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    def request(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def _send():
            transport = httpx.ASGITransport(app=self.asgi_app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_send())

    def get(self, url: str, **kwargs):
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs):
        return self.request("POST", url, **kwargs)

    def put(self, url: str, **kwargs):
        return self.request("PUT", url, **kwargs)


@pytest.fixture(scope="module")
def client():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)

    db = TestingSession()
    seed_initial_data(db)
    db.close()

    def override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    yield ASGISyncClient(app)
    app.dependency_overrides.clear()
    engine.dispose()
    try:
        os.remove(db_path)
    except OSError:
        pass


# -------------------- UNIT TESTS --------------------


def test_security_hashing_and_token_purpose_isolation():
    pw = "MaritimeSecret!2026"
    hashed = hash_password(pw)
    assert verify_password(pw, hashed) is True
    assert verify_password("wrong", hashed) is False

    reset_tok = create_password_reset_token(1, "admin@portpulse.io")
    assert verify_password_reset_token(reset_tok) is not None

    access_tok = create_access_token({"sub": "1", "role": "administrator"})
    assert verify_password_reset_token(access_tok) is None


def test_geo_haversine_and_cpa_tcpa():
    dist = haversine_nm(11.7186, 79.7764, 11.7186, 79.9764)
    assert 11.0 < dist < 12.5

    cur_dist, cpa, tcpa = compute_cpa_tcpa(
        11.75, 79.95, 14.0, 270.0,
        11.70, 79.90, 12.0, 0.0,
    )
    assert cur_dist > 0
    assert cpa >= 0
    assert isinstance(tcpa, float)


def test_scipy_jit_optimizer_respects_bounds_and_reduces_wait():
    now = datetime.now(timezone.utc)
    target = now + timedelta(hours=18)
    res = optimize_jit_arrival(
        vessel_name="MV Test Carrier",
        remaining_distance_nm=180.0,
        current_speed_knots=16.5,
        target_berth_ready_time=target,
        min_speed_knots=7.5,
        max_speed_knots=20.0,
        propulsion_coeff=0.0118,
        aux_fuel_tpd=3.0,
        wave_height_m=1.2,
        wind_speed_knots=12.0,
        reference_time=now,
    )
    opt_sp = res["scenario_b_optimized"]["recommended_speed_knots"]
    assert 7.5 <= opt_sp <= 20.0
    assert res["comparison"]["fuel_saved_tonnes"] > 0
    assert res["comparison"]["co2_avoided_tonnes"] > 0
    assert res["comparison"]["waiting_time_reduced_hours"] > 0
    assert "ADVISORY ONLY" in res["advisory_disclaimer"]


def test_simpy_all_six_scenarios():
    assert len(SCENARIO_CATALOG) == 6
    for sc in SCENARIO_CATALOG:
        out = run_digital_twin_simulation(sc["scenario_key"])
        assert out["data_source"] == "SIMULATED"
        assert out["summary"]["congestion_level"] in {"LOW", "MODERATE", "HIGH"}
        assert out["traditional"]["avg_wait_hours"] >= 0
        assert out["jit_optimized"]["avg_wait_hours"] >= 0


def test_ml_synthetic_predictor_outputs_uncertainty_and_disclaimer():
    out = predict_berth_release(
        reference_time=datetime.now(timezone.utc),
        arrival_time=datetime.now(timezone.utc) - timedelta(hours=4),
        cargo_handling_hours=18.0,
        vessel_dwt_k=30.0,
        vessel_draught_m=9.5,
        wave_height_m=1.4,
        wind_speed_knots=14.0,
        port_congestion_ratio=0.5,
        reported_delay_hours=1.5,
        maintenance_flag=0,
        restriction_flag=0,
        historical_avg_turnaround_h=20.0,
        berth_operational_status="Occupied",
    )
    assert out["is_synthetic_model"] is True
    assert 50.0 <= out["confidence_score"] <= 95.0
    assert out["window_end"] > out["window_start"]
    assert "synthetic" in out["disclaimer"].lower()


# -------------------- API, SECURITY & INTEGRATION TESTS --------------------


def test_health_and_core_reads(client: ASGISyncClient):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    v = client.get("/api/vessels")
    assert v.status_code == 200
    assert v.json()["count"] >= 8

    b = client.get("/api/berths")
    assert b.status_code == 200
    assert b.json()["summary"]["total_berths"] >= 2

    p = client.get("/api/predictions")
    assert p.status_code == 200
    assert len(p.json()["items"]) >= 2

    c = client.get("/api/vessels/conflicts/awareness")
    assert c.status_code == 200
    assert "ADVISORY" in c.json()["advisory_warning"]


def test_authentication_rbac_and_token_rejection(client: ASGISyncClient):
    bad = client.post("/api/auth/login", json={"username_or_email": "admin", "password": "wrong"})
    assert bad.status_code == 401

    invalid = client.get("/api/auth/me", headers={"Authorization": "Bearer forged.jwt.token"})
    assert invalid.status_code == 401

    adm_tok = client.post("/api/auth/demo-login/administrator").json()["access_token"]
    op_tok = client.post("/api/auth/demo-login/port_operator").json()["access_token"]
    view_tok = client.post("/api/auth/demo-login/viewer").json()["access_token"]

    r_forbid_restr = client.post(
        "/api/restrictions",
        headers={"Authorization": f"Bearer {view_tok}"},
        json={
            "title": "Blocked",
            "category": "Port Restriction",
            "reason": "Test",
            "start_time": "2026-12-06T12:00:00Z",
            "end_time": "2026-12-06T18:00:00Z",
        },
    )
    assert r_forbid_restr.status_code == 403

    r_forbid_ack = client.put("/api/alerts/1/acknowledge", headers={"Authorization": f"Bearer {view_tok}"})
    assert r_forbid_ack.status_code == 403

    r_forbid_users = client.get("/api/auth/users", headers={"Authorization": f"Bearer {op_tok}"})
    assert r_forbid_users.status_code == 403

    r_adm_users = client.get("/api/auth/users", headers={"Authorization": f"Bearer {adm_tok}"})
    assert r_adm_users.status_code == 200
    assert len(r_adm_users.json()) >= 4


def test_forgot_password_cannot_hijack_account(client: ASGISyncClient):
    r_fp = client.post("/api/auth/forgot-password", json={"email": "admin@portpulse.io"})
    assert r_fp.status_code == 200
    assert "reset_token" not in r_fp.json()

    r_login = client.post(
        "/api/auth/login",
        json={"username_or_email": "admin@portpulse.io", "password": "Admin@123"},
    )
    assert r_login.status_code == 200

    acc_tok = r_login.json()["access_token"]
    r_bad_reset = client.post(
        "/api/auth/reset-password",
        json={"reset_token": acc_tok, "new_password": "NewPassword123"},
    )
    assert r_bad_reset.status_code == 400


def test_input_validation_and_sql_injection_safety(client: ASGISyncClient):
    adm_tok = client.post("/api/auth/demo-login/administrator").json()["access_token"]
    headers = {"Authorization": f"Bearer {adm_tok}"}

    sqli = client.get("/api/vessels", params={"search": "' OR '1'='1'; DROP TABLE vessels; --"})
    assert sqli.status_code == 200
    assert sqli.json()["count"] == 0

    bad_vessel = client.post(
        "/api/vessels",
        headers=headers,
        json={"name": "Bad Lat", "imo": "9999991", "mmsi": "419999991", "latitude": 145.0, "longitude": 79.8},
    )
    assert bad_vessel.status_code == 422

    bad_jit = client.post(
        "/api/optimizer/jit",
        headers=headers,
        json={
            "remaining_distance_nm": 120,
            "current_speed_knots": 14,
            "target_berth_ready_time": "2026-12-07T10:00:00Z",
            "min_speed_knots": 18.0,
            "max_speed_knots": 12.0,
        },
    )
    assert bad_jit.status_code == 422

    bad_restr = client.post(
        "/api/restrictions",
        headers=headers,
        json={
            "title": "Invalid Window",
            "category": "Berth Maintenance",
            "reason": "Testing date check",
            "start_time": "2026-12-06T18:00:00Z",
            "end_time": "2026-12-06T12:00:00Z",
        },
    )
    assert bad_restr.status_code == 422


def test_restriction_cascade_and_csv_auth_sanitization(client: ASGISyncClient):
    adm_tok = client.post("/api/auth/demo-login/administrator").json()["access_token"]
    headers = {"Authorization": f"Bearer {adm_tok}"}

    r_create = client.post(
        "/api/restrictions",
        headers=headers,
        json={
            "port_code": "INCUD",
            "berth_id": 2,
            "title": "Pytest Cascade Maintenance",
            "category": "Berth Maintenance",
            "severity": "HIGH",
            "reason": "Scheduled gantry test",
            "start_time": "2026-12-06T12:00:00Z",
            "end_time": "2026-12-06T22:00:00Z",
            "is_active": True,
        },
    )
    assert r_create.status_code == 200
    rid = r_create.json()["restriction_id"]
    b2 = client.get("/api/berths/2").json()
    assert b2["physical_status"] == "Empty"
    assert b2["operational_status"] == "Maintenance"

    r_tog = client.put(f"/api/restrictions/{rid}/toggle", headers=headers)
    assert r_tog.status_code == 200
    b2_after = client.get("/api/berths/2").json()
    assert b2_after["physical_status"] == "Empty"
    assert b2_after["operational_status"] in ("Available", "Reserved")

    assert client.get("/api/analytics/export/csv").status_code == 401
    r_csv = client.get("/api/analytics/export/csv", headers=headers)
    assert r_csv.status_code == 200
    assert "Vessel Name" in r_csv.text
