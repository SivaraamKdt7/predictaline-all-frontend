# PredictaLine frontend

PredictaLine is an industrial asset monitoring and digital twin interface. This repository contains the React frontend for asset hierarchy management, live telemetry, Twin State properties and alerts, ML prediction bindings, and interactive 3D and graph views.

## Run with Docker

Start the backend first (see its README), then run this from the repository root:

```sh
docker compose up --build -d
```

Open <http://localhost:5173>. Stop any `npm run dev` that already uses port 5173. Uploaded 3D models are kept in `public/models/` on the host.

## Run locally without Docker

Requirements: Node.js and npm, a running Application API, and a running Twin State API. The ML API is needed for MLOps Operations. MQTT over WebSocket is needed for the Health chart history.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local` instead of `cp`. Vite prints the local and network URLs. Open the network URL from a phone on the same network. Point the API and MQTT variables to addresses reachable from that phone; `localhost` on a phone refers to the phone itself.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_APPLICATION_API_BASE_URL` | `http://localhost:18081` | Asset hierarchy, asset models, and model migrations |
| `VITE_TWIN_STATE_API_URL` | `http://localhost:18082` | Twin definitions, bindings, rules, state, alerts, and the derived `/ws` live connection |
| `VITE_ML_API_URL` | `http://localhost:18080/api/v1` | MLOps pipeline, registry, and Data Lake operations |
| `VITE_HISTORIAN_API_URL` | `http://localhost:18085` | Time-series history |
| `VITE_MQTT_WS_URL` | `ws://<frontend hostname>:19083/mqtt` | Direct telemetry stream used for Health chart history |

The browser must be allowed to reach these services. Use HTTPS and matching `wss://` endpoints when serving the frontend over HTTPS. `VITE_` values are bundled into browser code, so do not put credentials in them.

## Main workflows

- **Configuration → Asset Models:** Define measurements and typed properties. Measurements on an existing model remain fixed; editing properties creates a new version. Preview and apply a model migration to move existing assets to that version. Removed or type-changed properties require an explicit archive resolution.
- **Asset Manage:** Create assets from model versions, map measurement MQTT topics, configure Twin State property rules, and enable prediction bindings for `anomaly_score`, `fault_class`, and `rul_estimate` when the numeric properties exist. A configured binding does not by itself mean a trained prediction model is available.
- **Health:** Show current Twin State values and alerts. Health charts retain a direct MQTT subscription for recent telemetry history.
- **Digital Twin:** Graph and 3D views use asset node UUIDs and the shared Twin State WebSocket cache. Link a 3D model to an asset, attach a value label to a selected mesh, and optionally assign that label an alert color and pulse. Alert effects apply to the linked mesh only.
- **AI Center → MLOps Operations:** Inspect and trigger managed ingestion or training DAGs, pause or resume their schedules, follow run task states, inspect registered model versions, and browse ELT batches and object metadata. Airflow, MLflow, and storage credentials remain in the backend.

Twin State uses one shared WebSocket connection per browser tab. REST snapshots provide initial data and a fallback when the WebSocket is unavailable. Asset and model definitions come from the backend; the frontend does not create its own property definitions.

## 3D model storage

The Vite model upload plugin in `plugins/modelUpload.ts` handles GLB uploads and saves model metadata, transforms, labels, and alert settings under `public/models/`. That directory is intentionally ignored by Git. Back up or move these files to persistent storage before replacing the server or deploying to a static host. A static build alone does not provide the `/api/models` upload and save routes.

## Checks

```sh
npm run build
```

This runs the TypeScript build and creates the Vite production bundle in `dist/`. The application still needs a live end-to-end check with the deployed APIs, MQTT broker, and an alert transition to verify WebSocket updates and 3D effects in the target environment.
