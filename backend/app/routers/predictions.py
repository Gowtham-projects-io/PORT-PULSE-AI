from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..ml.evaluate import get_model_evaluation_summary
from ..models import Berth, BerthPrediction, User
from ..schemas import PredictionRunRequest
from ..services.prediction_service import compute_and_store_berth_predictions
from ..utils.security import require_roles

router = APIRouter(prefix="/api/predictions", tags=["AI Berth Prediction"])


@router.get("")
def list_latest_predictions(db: Session = Depends(get_db)):
    berths = db.query(Berth).order_by(Berth.berth_code.asc()).all()
    items = []
    for b in berths:
        pred = (
            db.query(BerthPrediction)
            .filter(BerthPrediction.berth_id == b.id)
            .order_by(BerthPrediction.created_at.desc())
            .first()
        )
        if pred:
            items.append(
                {
                    "berth_id": b.id,
                    "berth_code": b.berth_code,
                    "berth_name": b.name,
                    "physical_status": b.physical_status,
                    "operational_status": b.operational_status,
                    "predicted_release_time": pred.predicted_release_time.isoformat(),
                    "window_start": pred.window_start.isoformat(),
                    "window_end": pred.window_end.isoformat(),
                    "confidence_score": pred.confidence_score,
                    "estimated_delay_hours": pred.estimated_delay_hours,
                    "uncertainty_hours": pred.uncertainty_hours,
                    "contributing_factors": pred.contributing_factors,
                    "model_name": pred.model_name,
                    "is_synthetic_model": pred.is_synthetic_model,
                    "data_freshness": pred.data_freshness,
                    "created_at": pred.created_at.isoformat(),
                }
            )
    return {
        "horizon": "48-72 hours",
        "model_evaluation": get_model_evaluation_summary(),
        "items": items,
    }


@router.post("/run")
def run_predictions(
    payload: PredictionRunRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles(["administrator", "port_operator", "shipping_operator"])),
):
    weather_override = {}
    if payload.wave_height_m is not None:
        weather_override["wave_height_m"] = payload.wave_height_m
    if payload.wind_speed_knots is not None:
        weather_override["wind_speed_knots"] = payload.wind_speed_knots

    preds = compute_and_store_berth_predictions(
        db,
        berth_id=payload.berth_id,
        weather_override=weather_override or None,
        extra_delay_hours=payload.extra_delay_hours,
    )
    return {
        "status": "ok",
        "generated_count": len(preds),
        "predictions": list_latest_predictions(db),
    }
