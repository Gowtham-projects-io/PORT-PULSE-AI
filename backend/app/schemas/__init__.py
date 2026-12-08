from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, model_validator


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserCreate(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=60)
    full_name: str = Field(..., min_length=2, max_length=120)
    organization: str = Field(default="Maritime Partner", max_length=200)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = "viewer"


class UserLogin(BaseModel):
    username_or_email: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    organization: Optional[str] = Field(default=None, max_length=200)
    role: Optional[str] = None
    is_active: Optional[bool] = None
    assigned_vessel_imos: Optional[List[str]] = None


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    reset_token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserOut(BaseModel):
    id: int
    email: str
    username: str
    full_name: str
    organization: str
    role: str
    is_active: bool
    assigned_vessel_imos: List[str] = []
    created_at: datetime

    class Config:
        from_attributes = True


class VesselCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    imo: str = Field(..., min_length=5, max_length=20)
    mmsi: str = Field(..., min_length=5, max_length=20)
    vessel_type: str = "Container Ship"
    flag: str = "India"
    length_m: float = Field(default=180.0, gt=10.0, le=450.0)
    beam_m: float = Field(default=28.0, gt=3.0, le=80.0)
    draught_m: float = Field(default=9.5, gt=1.0, le=30.0)
    dwt: float = Field(default=28000.0, gt=100.0, le=500000.0)
    min_speed_knots: float = Field(default=7.5, ge=2.0, le=20.0)
    max_speed_knots: float = Field(default=20.0, gt=5.0, le=40.0)
    design_speed_knots: float = Field(default=14.5, gt=3.0, le=35.0)
    propulsion_coeff: float = Field(default=0.0115, gt=0.0005, le=0.2)
    aux_fuel_tpd: float = Field(default=2.8, ge=0.1, le=30.0)
    latitude: float = Field(default=11.75, ge=-90.0, le=90.0)
    longitude: float = Field(default=79.95, ge=-180.0, le=180.0)
    speed_knots: float = Field(default=13.0, ge=0.0, le=45.0)
    heading_deg: float = Field(default=260.0, ge=0.0, lt=360.0)
    course_deg: float = Field(default=260.0, ge=0.0, lt=360.0)
    destination: str = Field(default="Cuddalore Port (INCUD)", max_length=120)
    port_code: str = Field(default="INCUD", max_length=20)
    eta: Optional[datetime] = None
    operational_status: Literal[
        "Sailing", "Approaching", "Anchored", "Waiting", "Berthed", "Departed"
    ] = "Approaching"
    data_source: str = "MANUAL"

    @model_validator(mode="after")
    def check_speed_bounds(self):
        if self.max_speed_knots <= self.min_speed_knots:
            raise ValueError("max_speed_knots must be greater than min_speed_knots")
        return self


class VesselUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    speed_knots: Optional[float] = Field(default=None, ge=0.0, le=45.0)
    heading_deg: Optional[float] = Field(default=None, ge=0.0, lt=360.0)
    course_deg: Optional[float] = Field(default=None, ge=0.0, lt=360.0)
    draught_m: Optional[float] = Field(default=None, gt=1.0, le=30.0)
    destination: Optional[str] = Field(default=None, max_length=120)
    eta: Optional[datetime] = None
    operational_status: Optional[
        Literal["Sailing", "Approaching", "Anchored", "Waiting", "Berthed", "Departed"]
    ] = None
    data_source: Optional[str] = None


class BerthCreate(BaseModel):
    port_code: str = Field(default="INCUD", max_length=20)
    port_name: str = Field(default="Cuddalore Port (Demo)", max_length=120)
    berth_code: str = Field(..., min_length=2, max_length=30)
    name: str = Field(..., min_length=2, max_length=120)
    terminal: str = Field(default="Main Cargo Terminal", max_length=120)
    max_length_m: float = Field(default=210.0, gt=20.0, le=500.0)
    max_draught_m: float = Field(default=11.5, gt=2.0, le=30.0)
    cranes_count: int = Field(default=2, ge=0, le=20)
    latitude: float = Field(default=11.715, ge=-90.0, le=90.0)
    longitude: float = Field(default=79.779, ge=-180.0, le=180.0)
    physical_status: Literal["Empty", "Occupied"] = "Empty"
    operational_status: Literal[
        "Available", "Occupied", "Reserved", "Maintenance", "Temporarily Unavailable"
    ] = "Available"
    is_prototype_assumption: bool = True
    notes: str = ""


class BerthUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    physical_status: Optional[Literal["Empty", "Occupied"]] = None
    operational_status: Optional[
        Literal["Available", "Occupied", "Reserved", "Maintenance", "Temporarily Unavailable"]
    ] = None
    cranes_count: Optional[int] = Field(default=None, ge=0, le=20)
    notes: Optional[str] = None


class BerthAssignRequest(BaseModel):
    vessel_id: Optional[int] = None
    vessel_name: Optional[str] = Field(default=None, max_length=200)
    arrival_time: datetime
    expected_departure: datetime
    cargo_type: str = Field(default="Containerized / General", max_length=100)
    cargo_handling_hours: float = Field(default=18.0, gt=0.5, le=240.0)
    delay_hours: float = Field(default=0.0, ge=0.0, le=72.0)
    delay_reason: str = Field(default="", max_length=255)

    @model_validator(mode="after")
    def check_window(self):
        arr = self.arrival_time if self.arrival_time.tzinfo else self.arrival_time.replace(tzinfo=timezone.utc)
        dep = (
            self.expected_departure
            if self.expected_departure.tzinfo
            else self.expected_departure.replace(tzinfo=timezone.utc)
        )
        if dep <= arr:
            raise ValueError("expected_departure must be after arrival_time")
        return self


class BerthDelayRequest(BaseModel):
    assignment_id: Optional[int] = None
    extra_delay_hours: float = Field(..., ge=0.0, le=72.0)
    reason: str = Field(default="Cargo handling delay", min_length=2, max_length=255)
    new_expected_departure: Optional[datetime] = None


class PredictionRunRequest(BaseModel):
    berth_id: Optional[int] = None
    wave_height_m: Optional[float] = Field(default=None, ge=0.0, le=15.0)
    wind_speed_knots: Optional[float] = Field(default=None, ge=0.0, le=80.0)
    extra_delay_hours: float = Field(default=0.0, ge=0.0, le=72.0)


class JITOptimizeRequest(BaseModel):
    vessel_id: Optional[int] = None
    vessel_name: Optional[str] = None
    remaining_distance_nm: float = Field(..., gt=0.1, le=5000.0)
    current_speed_knots: float = Field(..., gt=1.0, le=35.0)
    target_berth_ready_time: datetime
    min_speed_knots: float = Field(default=7.5, ge=4.0, le=20.0)
    max_speed_knots: float = Field(default=20.5, ge=6.0, le=35.0)
    propulsion_coeff: float = Field(default=0.0118, gt=0.001, le=0.1)
    aux_fuel_tpd: float = Field(default=3.0, ge=0.2, le=20.0)
    fuel_price_usd_per_tonne: float = Field(default=620.0, ge=100.0, le=3000.0)
    wave_height_m: float = Field(default=1.2, ge=0.0, le=12.0)
    wind_speed_knots: float = Field(default=13.0, ge=0.0, le=65.0)
    save_estimate: bool = True

    @model_validator(mode="after")
    def check_speeds(self):
        if self.max_speed_knots <= self.min_speed_knots:
            raise ValueError("max_speed_knots must exceed min_speed_knots")
        return self


class RestrictionCreate(BaseModel):
    port_code: str = Field(default="INCUD", max_length=20)
    berth_id: Optional[int] = None
    title: str = Field(..., min_length=3, max_length=200)
    category: Literal[
        "Berth Maintenance",
        "Emergency Closure",
        "Weather Restriction",
        "Naval/Security Restriction",
        "Port Restriction",
    ]
    severity: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"] = "HIGH"
    reason: str = Field(..., min_length=3, max_length=1000)
    start_time: datetime
    end_time: datetime
    is_active: bool = True

    @model_validator(mode="after")
    def check_dates(self):
        st = self.start_time if self.start_time.tzinfo else self.start_time.replace(tzinfo=timezone.utc)
        en = self.end_time if self.end_time.tzinfo else self.end_time.replace(tzinfo=timezone.utc)
        if en <= st:
            raise ValueError("end_time must be after start_time")
        return self


class SimulationRunRequest(BaseModel):
    scenario_key: str = Field(..., min_length=2, max_length=60)
    overrides: Dict[str, Any] = {}
    apply_to_shared_state: bool = False


class AlertCreate(BaseModel):
    severity: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"] = "MODERATE"
    category: str = Field(default="OperationalRestriction", min_length=2, max_length=60)
    affected_vessel: Optional[str] = Field(default=None, max_length=200)
    affected_berth: Optional[str] = Field(default=None, max_length=80)
    reason: str = Field(..., min_length=3, max_length=1000)
    recommended_review: str = Field(..., min_length=3, max_length=1000)
