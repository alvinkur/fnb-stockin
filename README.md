# STOCKIN

A web app that forecasts hourly customer visits at a coffee shop and turns the forecast into an
ingredient preparation list.

## Features

- Hourly visit forecast for 1–7 days ahead, per store
- Dashboard summary: tomorrow's forecast, busiest hours, and a 7-day overview
- Ingredient preparation list based on the forecast and recipes
- Upload new sales data (CSV) and test model accuracy on it
- Model evaluation page

## Tech Stack

- Frontend: React, Vite, Tailwind CSS, Recharts
- Backend: Python, FastAPI, pandas
- Model: LightGBM (Poisson objective)

## How It Works

```
Browser (React)  ──POST /api/forecast──▶  FastAPI  ──▶  LightGBM model
```

1. Transactions are aggregated into unique visit counts per store and hour.
2. Features are built from the visit counts 7, 14, 21, and 28 days earlier, plus hour and weekday.
3. The target is divided by each store's average visits (`store_level`), so a single model works
   for all stores. Predictions are multiplied back by `store_level`.
4. Visit forecasts are combined with recipes and a stock buffer to produce the preparation list.

## Project Structure

| Path | Contents |
| --- | --- |
| `web/` | Frontend |
| `backend/` | FastAPI API, feature pipeline, and training script |
| `backend/artifacts/` | Trained model (`model.txt`, `meta.json`) |
| `fnb_dataset.csv` | Transaction dataset |

## Running

Requirements: Python 3.11–3.13, [uv](https://docs.astral.sh/uv/), and Node.js.

Backend:

```bash
cd backend
uv sync
uv run uvicorn main:app --reload --port 8000
```

Frontend (in another terminal):

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173.

For production, run `npm run build` in `web/`, then run only the backend. It serves the built
frontend at `/`.

## Deployment

Frontend on Vercel (Root Directory `web`, env `VITE_API_URL` = backend URL). Backend on Render/Railway
from `backend/Dockerfile` (root directory `backend`), with `FNB_CORS_ORIGINS` set to the Vercel domain.

## Retraining the Model

```bash
cd backend
uv sync --group train
uv run python train.py
```

Restart the server afterwards.

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Service status |
| GET | `/api/meta` | Stores, opening hours, and recipes |
| POST | `/api/forecast` | Visit forecast for 1–7 days |
| POST | `/api/backtest` | Evaluate uploaded data against the model |

Example:

```bash
curl -s http://127.0.0.1:8000/api/health

curl -s -X POST http://127.0.0.1:8000/api/forecast \
  -H 'Content-Type: application/json' \
  -d '{"visits": [], "days": 7}'
```

`visits` holds uploaded data as `[store_id, "YYYY-MM-DD", hour, visits]` rows. If empty, the backend
uses the bundled history (1 January – 30 June 2023).

## Evaluation Results

The model was trained on data up to 31 May 2023 and tested on June 2023 (WAPE, lower is better).

| Model | Hourly | Daily |
| --- | ---: | ---: |
| LightGBM (Poisson) | 26.9% | 11.8% |
| Random Forest | 27.7% | 12.3% |
| Historical average | 34.3% | 18.7% |
| Seasonal naive | 43.7% | 19.7% |

## Uploading New Data

Choose a CSV file in the **New data** tab. The file is processed in the browser. Required columns:
`transaction_date` (`dd-mm-yyyy`), `transaction_time` (`hh:mm:ss`), and `store_id` (3, 5, or 8).
The model is not retrained when data is uploaded.

## Limitations

- The data covers only six months, so yearly seasonality is not learned.
- The dataset is public, not real shop data.
- Recipes and stock buffers are assumptions.
- Weather, holidays, and promotions are not used.

## References

Dataset: Coffee Shop Sales from Maven Analytics.
