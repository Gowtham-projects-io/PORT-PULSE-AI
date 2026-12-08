# PORT PULSE
**Right Speed. Right Time. Right Berth.**

AI-Powered Maritime Port Congestion Prediction, 3D Digital Twin, and Just-In-Time (JIT) Vessel Arrival Optimization Platform.

## Architecture
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Leaflet, Three.js / React Three Fiber / Drei, jsPDF
- **Backend**: Python, FastAPI, SQLAlchemy, Pydantic, XGBoost, Scikit-learn, SciPy (`minimize_scalar`), SimPy
- **Database**: PostgreSQL + PostGIS schema (`backend/db/init_postgis.sql` & `docker-compose.yml`), with zero-config persistent local SQLite fallback (`port_pulse.db`)

## Quick Start

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173`. Use the instant role demo buttons (`Administrator`, `Port Operator`, `Shipping Operator`, `Viewer`) or sign in with:
- Admin: `admin@portpulse.io` / `Admin@123`
- Port Operator: `operator@portpulse.io` / `PortOp@123`
- Shipping Operator: `shipping@portpulse.io` / `ShipOp@123`
- Viewer: `viewer@portpulse.io` / `Viewer@123`
