from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import PortEvent, SimulationScenario, User
from ..schemas import SimulationRunRequest
from ..services.simulation_service import SCENARIO_CATALOG, run_digital_twin_simulation
from ..utils.security import get_current_user

router = APIRouter(prefix="/api/simulation", tags=["Digital Twin Simulation"])


@router.get("/scenarios")
def list_scenarios(db: Session = Depends(get_db)):
    rows = db.query(SimulationScenario).order_by(SimulationScenario.id.asc()).all()
    if not rows:
        return {"items": [run_digital_twin_simulation(s["scenario_key"]) for s in SCENARIO_CATALOG]}
    return {
        "items": [
            {
                "id": r.id,
                "scenario_key": r.scenario_key,
                "name": r.name,
                "description": r.description,
                "parameters": r.parameters,
                "results": r.results,
                "data_source": r.data_source,
                "last_run_at": r.last_run_at.isoformat() if r.last_run_at else None,
            }
            for r in rows
        ]
    }


@router.post("/run")
def run_scenario(
    payload: SimulationRunRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = run_digital_twin_simulation(payload.scenario_key, payload.overrides)
    now = datetime.now(timezone.utc)

    row = (
        db.query(SimulationScenario)
        .filter(SimulationScenario.scenario_key == payload.scenario_key)
        .first()
    )
    if row:
        row.parameters = result["parameters"]
        row.results = result
        row.last_run_at = now
        db.commit()

    if payload.apply_to_shared_state:
        db.add(
            PortEvent(
                port_code="INCUD",
                event_type="Simulation",
                description=f"Digital Twin scenario executed: {result['name']}",
                impact_hours=result["summary"]["traditional_avg_wait_hours"],
                created_by="Digital Twin Engine",
                data_source="SIMULATED",
            )
        )
        db.commit()

    return result
