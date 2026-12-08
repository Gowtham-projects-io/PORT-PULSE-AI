from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import FuelEstimate, User, Vessel
from ..schemas import JITOptimizeRequest
from ..services.optimization_service import optimize_jit_arrival
from ..utils.security import get_current_user

router = APIRouter(prefix="/api/optimizer", tags=["JIT Speed Optimizer"])


@router.post("/jit")
def run_jit_optimizer(
    payload: JITOptimizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    vessel = None
    vessel_name = payload.vessel_name or "Custom Vessel"
    min_sp = payload.min_speed_knots
    max_sp = payload.max_speed_knots
    prop_coeff = payload.propulsion_coeff
    aux_tpd = payload.aux_fuel_tpd

    if payload.vessel_id:
        vessel = db.query(Vessel).filter(Vessel.id == payload.vessel_id).first()
        if vessel:
            vessel_name = vessel.name
            min_sp = payload.min_speed_knots or vessel.min_speed_knots
            max_sp = payload.max_speed_knots or vessel.max_speed_knots
            prop_coeff = payload.propulsion_coeff or vessel.propulsion_coeff
            aux_tpd = payload.aux_fuel_tpd or vessel.aux_fuel_tpd

    result = optimize_jit_arrival(
        vessel_name=vessel_name,
        remaining_distance_nm=payload.remaining_distance_nm,
        current_speed_knots=payload.current_speed_knots,
        target_berth_ready_time=payload.target_berth_ready_time,
        min_speed_knots=min_sp,
        max_speed_knots=max_sp,
        propulsion_coeff=prop_coeff,
        aux_fuel_tpd=aux_tpd,
        fuel_price_usd_per_tonne=payload.fuel_price_usd_per_tonne,
        wave_height_m=payload.wave_height_m,
        wind_speed_knots=payload.wind_speed_knots,
    )

    if payload.save_estimate and vessel is not None and current_user.role != "viewer":
        comp = result["comparison"]
        fe = FuelEstimate(
            vessel_id=vessel.id,
            remaining_distance_nm=payload.remaining_distance_nm,
            traditional_speed_knots=result["scenario_a_traditional"]["speed_knots"],
            optimized_speed_knots=result["scenario_b_optimized"]["recommended_speed_knots"],
            traditional_fuel_tonnes=result["scenario_a_traditional"]["total_fuel_tonnes"],
            optimized_fuel_tonnes=result["scenario_b_optimized"]["total_fuel_tonnes"],
            fuel_saved_tonnes=comp["fuel_saved_tonnes"],
            co2_avoided_tonnes=comp["co2_avoided_tonnes"],
            waiting_reduced_hours=comp["waiting_time_reduced_hours"],
            estimated_cost_savings_usd=comp["estimated_cost_savings_usd"],
            is_estimate=True,
            data_source="SIMULATED",
        )
        db.add(fe)
        db.commit()

    return result


@router.get("/history")
def get_jit_history(db: Session = Depends(get_db)):
    rows = (
        db.query(FuelEstimate)
        .options(joinedload(FuelEstimate.vessel))
        .order_by(FuelEstimate.created_at.desc())
        .limit(25)
        .all()
    )
    items = []
    for r in rows:
        v = r.vessel
        items.append(
            {
                "id": r.id,
                "vessel_id": r.vessel_id,
                "vessel_name": v.name if v else f"Vessel #{r.vessel_id}",
                "remaining_distance_nm": r.remaining_distance_nm,
                "traditional_speed_knots": r.traditional_speed_knots,
                "optimized_speed_knots": r.optimized_speed_knots,
                "traditional_fuel_tonnes": r.traditional_fuel_tonnes,
                "optimized_fuel_tonnes": r.optimized_fuel_tonnes,
                "fuel_saved_tonnes": r.fuel_saved_tonnes,
                "co2_avoided_tonnes": r.co2_avoided_tonnes,
                "waiting_reduced_hours": r.waiting_reduced_hours,
                "estimated_cost_savings_usd": r.estimated_cost_savings_usd,
                "is_estimate": r.is_estimate,
                "data_source": r.data_source,
                "created_at": r.created_at.isoformat(),
            }
        )
    return {"items": items}
