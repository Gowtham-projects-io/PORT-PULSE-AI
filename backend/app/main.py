import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, SessionLocal, engine
from .models import Vessel
from .routers import (
    alerts,
    analytics,
    auth,
    berths,
    optimizer,
    predictions,
    restrictions,
    simulation,
    vessels,
    weather,
)
from .services.ais_service import get_ais_feed_status, step_simulated_ais
from .utils.seed import seed_initial_data

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=f"{settings.TAGLINE} — AI-Powered Maritime Port Congestion Prediction & JIT Vessel Arrival Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(vessels.router)
app.include_router(berths.router)
app.include_router(predictions.router)
app.include_router(optimizer.router)
app.include_router(weather.router)
app.include_router(alerts.router)
app.include_router(simulation.router)
app.include_router(analytics.router)
app.include_router(restrictions.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "tagline": settings.TAGLINE,
        "database_backend": "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql+postgis",
        "ais_feed": get_ais_feed_status(),
    }


@app.websocket("/ws/ais")
async def ais_websocket_stream(websocket: WebSocket):
    """
    Secure backend WebSocket stream for vessel AIS updates.
    Relays live AISStream.io when configured; otherwise streams clearly tagged
    SIMULATED vessel positions every 5 seconds.
    """
    await websocket.accept()
    try:
        while True:
            db = SessionLocal()
            try:
                step_simulated_ais(db, step_minutes=0.5)
                rows = db.query(Vessel).all()
                payload = {
                    "type": "ais_update",
                    "data_source": "LIVE" if settings.AISSTREAM_API_KEY else "SIMULATED",
                    "vessels": [
                        {
                            "id": v.id,
                            "name": v.name,
                            "imo": v.imo,
                            "latitude": v.latitude,
                            "longitude": v.longitude,
                            "speed_knots": v.speed_knots,
                            "heading_deg": v.heading_deg,
                            "operational_status": v.operational_status,
                            "data_source": v.data_source,
                        }
                        for v in rows
                    ],
                }
            finally:
                db.close()

            await websocket.send_json(payload)
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        return
