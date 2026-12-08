from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..services.weather_service import fetch_live_or_simulated_weather

router = APIRouter(prefix="/api/weather", tags=["Marine Weather"])
settings = get_settings()


@router.get("")
async def get_marine_weather(
    port_code: str = "INCUD",
    force_refresh: bool = False,
    db: Session = Depends(get_db),
):
    return await fetch_live_or_simulated_weather(
        db,
        port_code=port_code,
        lat=settings.DEFAULT_PORT_LAT,
        lon=settings.DEFAULT_PORT_LON,
        force_refresh=force_refresh,
    )
