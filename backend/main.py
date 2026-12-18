import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from service import ForecastService

# lokasi model dan hasil build website
ROOT = Path(__file__).resolve().parent
ARTIFACTS = Path(os.environ.get("FNB_ARTIFACTS", ROOT / "artifacts"))
WEB_DIST = Path(os.environ.get("FNB_WEB_DIST", ROOT.parent / "web" / "dist"))

# model harus sudah dilatih dulu
if not (ARTIFACTS / "model.txt").exists():
    raise RuntimeError(
        f"Artifact model belum ada di {ARTIFACTS}. Jalankan: uv run python train.py"
    )

svc = ForecastService(ARTIFACTS)

app = FastAPI(
    title="StockIn Forecast",
    version="0.1.0",
    description="LightGBM (Poisson) hourly visit",
)

# izinkan frontend (vite dev server) memanggil API ini
origins = [
    o.strip()
    for o in os.environ.get(
        "FNB_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# bentuk data yang dikirim frontend: [store_id, "YYYY-MM-DD", jam, kunjungan]
class ForecastRequest(BaseModel):
    visits: list[tuple[str, str, int, float]] = Field(default_factory=list, max_length=200_000)
    days: int = Field(7, ge=1, le=7)


class BacktestRequest(BaseModel):
    visits: list[tuple[str, str, int, float]] = Field(default_factory=list, max_length=200_000)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "model": "LightGBM (Poisson)",
        "trained_until": svc.trained_until.strftime("%Y-%m-%d"),
        "stores": list(svc.meta["stores"].values()),
        "history_rows": int(len(svc.history)),
    }


@app.get("/api/meta")
def meta():
    return svc.public_meta()


@app.post("/api/forecast")
def forecast(payload: ForecastRequest):
    try:
        return svc.forecast(payload.visits, payload.days)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@app.post("/api/backtest")
def backtest(payload: BacktestRequest):
    try:
        return svc.backtest(payload.visits)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


# kalau website sudah di-build, sajikan sekalian dari sini
if WEB_DIST.is_dir():
    app.mount("/", StaticFiles(directory=str(WEB_DIST), html=True), name="site")
else:

    @app.get("/")
    def index():
        return {
            "message": "API aktif. Jalankan `npm run build` di ../web agar situs ikut disajikan.",
            "docs": "/docs",
        }
