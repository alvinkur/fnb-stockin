"""Pipeline data dan fitur.

Kunjungan per jam dibagi dengan rata-rata bergulir per toko, lalu rasionya
diprediksi dengan LightGBM (Poisson). Training dan serving memakai modul yang
sama supaya definisi fiturnya tidak melenceng.
"""

import numpy as np
import pandas as pd

LAGS = (7, 14, 21, 28)
FEATURES = [
    "store_id",
    "hour",
    "day_of_week",
    "is_weekend",
    "lag_7d_ratio",
    "lag_14d_ratio",
    "lag_21d_ratio",
    "lag_28d_ratio",
    "mean_4w_ratio",
]
TARGET = "visits"
TRAIN_END = pd.Timestamp("2023-05-31")
TEST_START = pd.Timestamp("2023-06-01")
HOURS = list(range(6, 21))

# Takaran bahan per item terjual (asumsi dari notebook).
RECIPE = {
    "Coffee": {"biji_kopi_g": 18, "susu_ml": 150},
    "Tea": {"teh_g": 3},
    "Drinking Chocolate": {"cokelat_g": 30, "susu_ml": 200},
    "Bakery": {"roti_unit": 1},
    "Flavours": {"sirup_ml": 15},
    "Coffee beans": {"biji_kopi_g": 340},
    "Loose Tea": {"teh_g": 100},
}


def load_transactions(path):
    """Baca export POS mentah, lalu buat kolom timestamp, date, dan hour."""
    df = pd.read_csv(path)
    # gabung tanggal + jam jadi satu kolom timestamp
    df["timestamp"] = pd.to_datetime(
        df["transaction_date"] + " " + df["transaction_time"],
        format="%d-%m-%Y %H:%M:%S",
    )
    df["date"] = df["timestamp"].dt.normalize()
    df["hour"] = df["timestamp"].dt.hour
    return df


def build_hourly(df):
    """Hitung kunjungan unik, jam buka, grid toko x tanggal x jam buka, dan info kualitas data."""
    # satu timestamp unik per toko = satu kunjungan (satu struk bisa banyak baris)
    visits = df[["store_id", "store_location", "timestamp"]].drop_duplicates()
    visits = visits.assign(
        date=visits["timestamp"].dt.normalize(),
        hour=visits["timestamp"].dt.hour,
    )

    hourly_counts = (
        visits.groupby(["store_id", "store_location", "date", "hour"])
        .size()
        .reset_index(name="visits")
    )

    # toko dianggap buka di jam tertentu kalau ada transaksi di >= 50% hari
    n_days = visits["date"].nunique()
    coverage = (
        hourly_counts.groupby(["store_location", "hour"]).size().unstack(0) / n_days
    )
    opening = {
        loc: sorted(int(h) for h in coverage.index[coverage[loc] >= 0.5])
        for loc in coverage.columns
    }

    stores = (
        visits[["store_id", "store_location"]]
        .drop_duplicates()
        .sort_values("store_id")
        .reset_index(drop=True)
    )
    id_by_location = dict(zip(stores["store_location"], stores["store_id"]))
    open_hours = {
        str(int(id_by_location[loc])): hours for loc, hours in opening.items()
    }

    dates = pd.date_range(visits["date"].min(), visits["date"].max(), freq="D")
    grid = build_grid(stores, open_hours, dates[0], dates[-1])
    hourly = grid.merge(
        hourly_counts, on=["store_id", "store_location", "date", "hour"], how="left"
    )

    observed = int(hourly["visits"].notna().sum())
    full_slots = len(stores) * len(dates) * len(HOURS)
    no_id = [c for c in df.columns if c != "transaction_id"]
    facts = {
        "rows": int(len(df)),
        "visits": int(len(visits)),
        "grid_slots": int(full_slots),
        "open_slots": int(len(hourly)),
        "zero_slots_before_rule": int(full_slots - observed),
        "zero_slots_in_open_hours": int(len(hourly) - observed),
        "duplicates_no_id": int(df.duplicated(subset=no_id).sum()),
        "missing_ids": int(
            df["transaction_id"].max() - df["transaction_id"].min() + 1 - len(df)
        ),
        "size_not_defined": int((df["Size"] == "Not Defined").sum()),
    }

    return {
        "visits": visits,
        "hourly_counts": hourly_counts,
        "hourly": hourly,
        "stores": stores,
        "open_hours": open_hours,
        "opening": opening,
        "facts": facts,
    }


def build_grid(stores, open_hours, start, end):
    """Satu baris per toko x tanggal x jam buka."""
    dates = pd.date_range(start, end, freq="D")
    rows = []
    for store_id, store_location in stores[
        ["store_id", "store_location"]
    ].itertuples(index=False):
        for day in dates:
            for hour in open_hours[str(int(store_id))]:
                rows.append((int(store_id), store_location, day, int(hour)))
    return pd.DataFrame(
        rows, columns=["store_id", "store_location", "date", "hour"]
    )


def make_features(data):
    """Fitur lag, rata-rata 4 minggu, store level, dan rasio."""
    data = data.sort_values(["store_id", "hour", "date"]).copy()
    # fitur kalender
    data["day_of_week"] = data["date"].dt.dayofweek
    data["is_weekend"] = (data["day_of_week"] >= 5).astype(int)

    # lag: kunjungan 7, 14, 21, 28 hari lalu di jam yang sama
    grouped = data.groupby(["store_id", "hour"])["visits"]
    for k in LAGS:
        data[f"lag_{k}d"] = grouped.shift(k)
    data["mean_4w"] = data[[f"lag_{k}d" for k in LAGS]].mean(axis=1)

    # store level = rata-rata kunjungan 7 hari terakhir (digeser 7 hari)
    daily = (
        data.groupby(["store_id", "date"], as_index=False)["visits"]
        .mean()
        .rename(columns={"visits": "daily_mean"})
    )
    daily["store_level"] = daily.groupby("store_id")["daily_mean"].transform(
        lambda s: s.shift(7).rolling(7, min_periods=3).mean()
    )
    data = data.merge(
        daily[["store_id", "date", "store_level"]],
        on=["store_id", "date"],
        how="left",
    )

    # bagi lag dengan store level supaya jadi rasio
    for col in [f"lag_{k}d" for k in LAGS] + ["mean_4w"]:
        data[f"{col}_ratio"] = data[col] / data["store_level"]

    return data.sort_values(["store_id", "date", "hour"]).reset_index(drop=True)


def observed_visits(hourly):
    """Ambil baris yang punya data asli; slot buka tanpa data tetap NaN."""
    return hourly[hourly["visits"].notna()].copy()


def fill_missing_lags(frame):
    """Random Forest tidak menerima NaN, jadi lag kosong diisi."""
    frame = frame.copy()
    for col in [f"lag_{k}d_ratio" for k in LAGS]:
        frame[col] = frame[col].fillna(frame["mean_4w_ratio"])
    return frame.fillna(1.0)


def make_matrix(frame):
    return frame[FEATURES].replace([np.inf, -np.inf], np.nan)


def fill_store_level(frame):
    """Pastikan setiap baris prediksi punya store level.

    Saat training NaN dibiarkan, tapi pengali store level tidak boleh NaN.
    Isi dengan nilai valid terakhir per toko, lalu rata-rata toko, lalu 1.0.
    """
    frame = frame.sort_values(["store_id", "date", "hour"]).copy()
    frame["store_level"] = frame.groupby("store_id")["store_level"].ffill()
    store_mean = frame.groupby("store_id")["store_level"].transform("mean")
    frame["store_level"] = (
        frame["store_level"].fillna(store_mean).fillna(1.0).clip(lower=1e-6)
    )
    return frame


def predict_visits(booster, frame):
    order = frame.index
    filled = fill_store_level(frame)
    # model memprediksi rasio, kalikan balik dengan store level
    raw = booster.predict(make_matrix(filled))
    pred = np.clip(raw * filled["store_level"].to_numpy(), 0, None)
    return pd.Series(pred, index=filled.index).reindex(order).to_numpy()


def safe_wape(actual, pred):
    actual = np.asarray(actual, dtype=float)
    pred = np.asarray(pred, dtype=float)
    mask = np.isfinite(actual) & np.isfinite(pred)
    if not mask.any() or actual[mask].sum() == 0:
        return None
    return float(np.abs(actual[mask] - pred[mask]).sum() / actual[mask].sum())


def safe_mae(actual, pred):
    actual = np.asarray(actual, dtype=float)
    pred = np.asarray(pred, dtype=float)
    mask = np.isfinite(actual) & np.isfinite(pred)
    return float(np.abs(actual[mask] - pred[mask]).mean()) if mask.any() else None


def safe_rmse(actual, pred):
    actual = np.asarray(actual, dtype=float)
    pred = np.asarray(pred, dtype=float)
    mask = np.isfinite(actual) & np.isfinite(pred)
    return float(np.sqrt(((actual[mask] - pred[mask]) ** 2).mean())) if mask.any() else None


def metrics(actual, pred):
    return {
        "MAE": safe_mae(actual, pred),
        "RMSE": safe_rmse(actual, pred),
        "WAPE": safe_wape(actual, pred),
    }
