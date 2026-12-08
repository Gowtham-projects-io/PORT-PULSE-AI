import os
from functools import lru_cache
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "PORT PULSE"
    APP_VERSION: str = "1.0.0"
    TAGLINE: str = "Right Speed. Right Time. Right Berth."

    # Database: uses PostgreSQL+PostGIS when DATABASE_URL is provided, else persistent local SQLite
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "sqlite:///./port_pulse.db"
    )

    SECRET_KEY: str = os.getenv("PORT_PULSE_SECRET_KEY", "port-pulse-maritime-command-secret-2026-dev")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    # External feeds (optional - falls back to realistic simulated feeds when empty)
    AISSTREAM_API_KEY: str = os.getenv("AISSTREAM_API_KEY", "")
    INCOIS_API_KEY: str = os.getenv("INCOIS_API_KEY", "")
    OPEN_METEO_MARINE_URL: str = "https://marine-api.open-meteo.com/v1/marine"
    OPEN_METEO_WEATHER_URL: str = "https://api.open-meteo.com/v1/forecast"

    # Default demonstration port: Cuddalore Port, Tamil Nadu, India
    DEFAULT_PORT_CODE: str = "INCUD"
    DEFAULT_PORT_NAME: str = "Cuddalore Port (Demo)"
    DEFAULT_PORT_LAT: float = 11.7186
    DEFAULT_PORT_LON: float = 79.7764

    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
        "https://port-pulse-ai.onrender.com",
    ]

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache
def get_settings() -> Settings:
    return Settings()
