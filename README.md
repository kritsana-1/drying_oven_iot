# Smart Drying Oven IoT

An IoT-enabled drying-oven monitoring system with a React dashboard, an Express API, and MySQL storage. It supports real-time and batch sensor telemetry, drying progress tracking, Google and local authentication, administrator controls, alerts, and Excel/CSV export.

## Features

- Real-time monitoring for two oven nodes: `NODE-01` and `NODE-02`
- Temperature, humidity, weight, fan RPM, and energy readings
- Drying batch management and target progress calculation
- Sensor history charts and batch history export
- Local account login and optional Google Sign-In
- Role-based administrator controls
- IoT telemetry ingestion and offline batch synchronization
- Optional demo telemetry simulator for local development
- Automatic MySQL database and table initialization

## Technology Stack

| Component | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Recharts, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Database | MySQL |
| Authentication | JWT, scrypt password hashing, Google Identity |
| Export | SheetJS (`xlsx`) |

## Project Structure

```text
drying_oven_iot/
├── backend/
│   ├── seeds/                  # Optional node seed data
│   └── src/
│       ├── config/             # Database connection and initialization
│       ├── middleware/         # Authentication and authorization
│       ├── routes/             # REST API routes
│       ├── scripts/            # Account seeding utilities
│       └── services/           # Demo IoT telemetry simulator
└── frontend/
    ├── public/                 # Icons and public assets
    └── src/
        ├── components/admin/   # Administrative interface
        ├── lib/                # API and application helpers
        └── pages/              # Dashboard, history, and authentication pages
```

## Prerequisites

- Node.js `20.19+` or `22.12+`
- npm
- MySQL `8+` (or a compatible server)

## Configuration

Create `backend/.env`:

```dotenv
PORT=5000

DB_HOST=localhost
DB_PORT=3306
DB_NAME=drying_oven_iot
DB_USER=root
DB_PASSWORD=

# Use a long, random value in deployed environments.
JWT_SECRET=replace-with-a-long-random-secret

# Optional: enable Google Sign-In.
GOOGLE_CLIENT_ID=

# Optional: generate demo sensor data every 3 seconds.
ENABLE_DEMO_SIMULATOR=false
```

Create `frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=
```

When `ENABLE_DEMO_SIMULATOR=true`, the backend requires an active drying batch and writes sample readings for `NODE-01` and `NODE-02`.

## Installation and Running

From the repository root:

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

Start MySQL, then run the backend and frontend in separate terminals:

```bash
# Terminal 1
cd backend
npm run dev
```

```bash
# Terminal 2
cd frontend
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

The backend automatically creates the configured database, tables, and default oven nodes (`NODE-01` and `NODE-02`) on startup.

## Optional Account Seeding

In a non-production environment, seed the development Google account profiles:

```bash
cd backend
npm run seed:google-accounts
```

## IoT API

Send live sensor readings to the backend:

```bash
curl -X POST http://localhost:5000/api/iot/telemetry \
  -H "Content-Type: application/json" \
  -d '{
    "node_id": "NODE-01",
    "temp_in": 56.2,
    "temp_out": 31.5,
    "humidity": 12.4,
    "weight": 124.50,
    "fan_rpm": 1400,
    "energy_kwh": 0.125
  }'
```

Supported sensor fields are `temp_in`, `temp_out`, `humidity`, `weight`, `fan_rpm`, and `energy_kwh`. An optional `batch_id` selects a batch; otherwise, telemetry is assigned to the latest active batch.

For offline batch synchronization:

```text
POST /api/iot/sync-batch
```

Its JSON body requires `node_id`, `batch_id`, and a `logs` array containing up to 1,000 sensor readings.

## Main API Areas

| Path | Purpose |
| --- | --- |
| `/api/health` | Database health check |
| `/api/auth` | Registration, login, password reset, and Google Sign-In |
| `/api/dashboard` | Real-time batch and sensor data |
| `/api/batches` | Drying batch management |
| `/api/nodes` | Oven node information |
| `/api/history` | Sensor and batch history |
| `/api/users` | Administrator user management |
| `/api/control` | Administrator device commands |
| `/api/alerts` | System alerts |
| `/api/iot` | Telemetry ingestion and synchronization |

## Testing and Builds

Backend:

```bash
cd backend
npm test
npm run build
npm start
```

Frontend:

```bash
cd frontend
npm test
npm run lint
npm run build
npm run preview
```
