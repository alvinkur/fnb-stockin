"""Latih model LightGBM (dari Droomaa/fnb-forecasting) dan simpan artifacts.

Cara pakai:
    uv run python train.py
    uv run python train.py --data ../fnb_dataset.csv --web ../web

Hasil:
    artifacts/model.txt       model LightGBM untuk service FastAPI
    artifacts/meta.json       toko, jam buka, riwayat, rate, resep
    ../web/src/results.json   data evaluasi untuk halaman statis
    ../web/src/model.json     metadata untuk browser (tanpa pohon/riwayat)

Evaluasi mengikuti notebook: training sampai 31 Mei 2023, tes 1-30 Juni 2023,
target kunjungan dibagi rata-rata bergulir per toko.
"""

import argparse
import json
from pathlib import Path

import holidays
import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import accuracy_score, f1_score

from evaluation import LABELS, fit_prophet, label_hours, prophet_frame, to_ds
from pipeline import (
    FEATURES,
    LAGS,
    RECIPE,
    TEST_START,
    TRAIN_END,
    build_grid,
    build_hourly,
    fill_missing_lags,
    load_transactions,
    make_features,
    make_matrix,
    metrics,
    observed_visits,
    predict_visits,
    safe_wape,
)

BEST = "LightGBM (Poisson)"
RF_NAME = "Random Forest"
HIST_NAME = "Rata-rata historis (baseline)"
NAIVE_NAME = "Seasonal naive (baseline)"
HOL_NAME = "LightGBM + hari libur"
PROPHET_NAME = "Prophet"
PROPHET_W_NAME = "Prophet (refit mingguan)"
MEAN4_NAME = "Rata-rata 4 minggu (baseline)"
MODELS = [
    BEST, HOL_NAME, RF_NAME, PROPHET_NAME, PROPHET_W_NAME,
    HIST_NAME, MEAN4_NAME, NAIVE_NAME,
]
FORECAST_START = pd.Timestamp("2023-07-01")
FORECAST_END = pd.Timestamp("2023-07-07")

PARAMS = {
    "objective": "poisson",
    "learning_rate": 0.03,
    "num_leaves": 31,
    "min_data_in_leaf": 20,
    "feature_fraction": 1.0,
    "bagging_fraction": 1.0,
    "lambda_l1": 0.0,
    "lambda_l2": 0.0,
    "seed": 42,
    "verbose": -1,
}
ROUNDS = 600


def train_booster(frame):
    target = frame["visits"] / frame["store_level"]
    dataset = lgb.Dataset(make_matrix(frame), label=target)
    return lgb.train(PARAMS, dataset, num_boost_round=ROUNDS)


def train_booster_holiday(frame):
    cols = [*FEATURES, "is_holiday"]
    target = frame["visits"] / frame["store_level"]
    matrix = frame[cols].replace([np.inf, -np.inf], np.nan)
    return lgb.train(PARAMS, lgb.Dataset(matrix, label=target), num_boost_round=ROUNDS)


def wape_table(frame):
    return {
        m: round(value, 4) if (value := safe_wape(frame["visits"], frame[m])) is not None else None
        for m in MODELS
    }


def json_date(value):
    return pd.Timestamp(value).strftime("%Y-%m-%d")


def main():
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default=str(root.parent / "fnb_dataset.csv"))
    parser.add_argument("--artifacts", default=str(root / "artifacts"))
    parser.add_argument("--web", default=str(root.parent / "web"))
    args = parser.parse_args()

    artifacts = Path(args.artifacts)
    web = Path(args.web)
    artifacts.mkdir(parents=True, exist_ok=True)

    print("Loading", args.data)
    df = load_transactions(args.data)
    built = build_hourly(df)
    hourly = built["hourly"]
    stores = built["stores"]
    open_hours = built["open_hours"]
    facts = built["facts"]
    store_ids = [str(int(s)) for s in stores["store_id"]]

    print(f"Rows: {len(df):,} | unique visits: {len(built['visits']):,}")
    print(f"Open slots: {facts['open_slots']:,} of {facts['grid_slots']:,}")

    data = make_features(hourly)
    us_holidays = holidays.country_holidays(
        "US", subdiv="NY", years=sorted(set(data["date"].dt.year) | {2023})
    )
    data["is_holiday"] = data["date"].dt.date.map(lambda d: int(d in us_holidays))
    model_data = data[data["visits"].notna() & data["store_level"].notna()].copy()
    train = model_data[model_data["date"] <= TRAIN_END].copy()
    test = model_data[model_data["date"] >= TEST_START].copy()
    print(f"Train rows: {len(train):,} | holdout rows: {len(test):,}")

    # prediksi holdout, resep sama dengan notebook
    keys = ["store_id", "day_of_week", "hour"]
    heatmap = train.groupby(keys)["visits"].mean().rename("heatmap")
    pattern = (
        (train["visits"] / train["store_level"])
        .groupby([train[k] for k in keys])
        .mean()
        .rename("pattern")
    )
    test = test.join(heatmap, on=keys).join(pattern, on=keys)
    test["heatmap_x_level"] = test["pattern"] * test["store_level"]
    test["last_week"] = test["lag_7d"].fillna(test["heatmap_x_level"])
    test["mean_4w"] = test["mean_4w"].fillna(test["heatmap_x_level"])

    booster_eval = train_booster(train)
    test[BEST] = np.clip(
        booster_eval.predict(make_matrix(test)) * test["store_level"].to_numpy(), 0, None
    )

    rf = RandomForestRegressor(
        n_estimators=300, min_samples_leaf=5, random_state=42, n_jobs=-1
    )
    rf.fit(fill_missing_lags(train[FEATURES]), train["visits"] / train["store_level"])
    test[RF_NAME] = np.clip(
        rf.predict(fill_missing_lags(test[FEATURES]))
        * test["store_level"].to_numpy(),
        0,
        None,
    )
    test[HIST_NAME] = test["heatmap_x_level"].clip(lower=0)
    test[MEAN4_NAME] = test["mean_4w"].clip(lower=0)
    test[NAIVE_NAME] = test["last_week"].clip(lower=0)

    booster_hol = train_booster_holiday(train)
    hol_matrix = test[[*FEATURES, "is_holiday"]].replace([np.inf, -np.inf], np.nan)
    test[HOL_NAME] = np.clip(
        booster_hol.predict(hol_matrix) * test["store_level"].to_numpy(), 0, None
    )

    # Prophet: satu model per toko, dilatih sekali sampai 31 Mei
    test[PROPHET_NAME] = np.nan
    test[PROPHET_W_NAME] = np.nan
    for store_id in test["store_id"].unique():
        in_store = test["store_id"] == store_id
        print(f"Prophet store {int(store_id)} ...")
        model = fit_prophet(prophet_frame(train[train["store_id"] == store_id]))
        test.loc[in_store, PROPHET_NAME] = model.predict(
            pd.DataFrame({"ds": to_ds(test[in_store])})
        )["yhat"].to_numpy()
        # versi refit: model dilatih ulang tiap awal minggu pada semua data sebelumnya
        for week_start in pd.date_range(TEST_START, "2023-06-30", freq="7D"):
            hist = model_data[
                (model_data["store_id"] == store_id) & (model_data["date"] < week_start)
            ]
            rows = in_store & test["date"].between(
                week_start, week_start + pd.Timedelta(days=6)
            )
            weekly = fit_prophet(prophet_frame(hist))
            test.loc[rows, PROPHET_W_NAME] = weekly.predict(
                pd.DataFrame({"ds": to_ds(test[rows])})
            )["yhat"].to_numpy()
    test[PROPHET_NAME] = test[PROPHET_NAME].clip(lower=0)
    test[PROPHET_W_NAME] = test[PROPHET_W_NAME].clip(lower=0)

    # label sepi/normal/ramai: dibandingkan per toko per minggu
    test["label_actual"] = label_hours(test, "visits")
    label_scores = {}
    for m in MODELS:
        predicted = label_hours(test, m)
        label_scores[m] = {
            "accuracy": round(float(accuracy_score(test["label_actual"], predicted)), 4),
            "macro_F1": round(
                float(f1_score(test["label_actual"], predicted, average="macro")), 4
            ),
        }
    test["label_best"] = label_hours(test, BEST)
    confusion = [
        [int(((test["label_actual"] == a) & (test["label_best"] == p)).sum()) for p in LABELS]
        for a in LABELS
    ]

    hourly_rows = [
        {"Model": m, **metrics(test["visits"], test[m])} for m in MODELS
    ]
    hourly_rows.sort(key=lambda r: r["WAPE"])

    daily = test.groupby(["store_id", "date"], as_index=False)[
        ["visits", *MODELS]
    ].sum()
    daily_rows = [
        {"Model": m, **metrics(daily["visits"], daily[m])} for m in MODELS
    ]
    daily_rows.sort(key=lambda r: r["WAPE"])

    by_store = {
        str(int(sid)): wape_table(group) for sid, group in test.groupby("store_id")
    }

    test["peak"] = np.where(
        test["hour"].between(7, 10), "Puncak 07-10", "Lainnya"
    )
    by_peak = {name: wape_table(group) for name, group in test.groupby("peak")}

    importance = {
        feature: round(float(value), 2)
        for feature, value in zip(
            FEATURES, booster_eval.feature_importance(importance_type="gain")
        )
    }

    # slot evaluasi untuk halaman explorer
    slots = test[["store_id", "date", "hour", "visits", *MODELS]].copy()
    slots["store_id"] = slots["store_id"].astype(int).astype(str)
    slots["date"] = slots["date"].dt.strftime("%Y-%m-%d")
    slots["visits"] = slots["visits"].astype(int)
    slots = slots.rename(columns={"store_id": "store", "visits": "actual"})
    for m in MODELS:
        slots[m] = slots[m].clip(lower=0).round(2)
    slot_columns = ["store", "date", "hour", "actual", *MODELS]

    # komposisi kategori (rate dari periode training)
    cat = (
        df.groupby(["store_id", "date", "hour", "product_category"], as_index=False)[
            "transaction_qty"
        ]
        .sum()
        .rename(columns={"transaction_qty": "qty"})
    )
    observed = observed_visits(hourly)
    cat_train = cat[cat["date"] < TEST_START]
    qty_train = cat_train.groupby(
        ["store_id", "hour", "product_category"], as_index=False
    )["qty"].sum()
    vis_train = (
        observed[observed["date"] < TEST_START]
        .groupby(["store_id", "hour"], as_index=False)["visits"]
        .sum()
    )
    rate = qty_train.merge(vis_train, on=["store_id", "hour"])
    rate["rate"] = rate["qty"] / rate["visits"]
    rates = [
        [int(row.store_id), int(row.hour), row.product_category, round(float(row.rate), 5)]
        for row in rate.itertuples(index=False)
        if row.visits > 0 and np.isfinite(row.rate)
    ]

    test_keys = test[["store_id", "date", "hour"]].drop_duplicates()
    act = cat.merge(test_keys, on=["store_id", "date", "hour"], how="inner")
    actual_categories = [
        [
            int(row.store_id),
            json_date(row.date),
            int(row.hour),
            row.product_category,
            int(row.qty),
        ]
        for row in act.itertuples(index=False)
    ]

    # data grafik deskriptif
    obs = observed
    pivot = obs.groupby(["hour", "store_id"])["visits"].mean().unstack("store_id")
    pivot.columns = [str(int(col)) for col in pivot.columns]
    hourly_avg = []
    for hour, row in pivot.iterrows():
        item = {"hour": int(hour)}
        for sid in store_ids:
            if sid in pivot.columns and pd.notna(row[sid]):
                item[sid] = round(float(row[sid]), 2)
        hourly_avg.append(item)

    weekly_frame = hourly.assign(
        week=hourly["date"].dt.to_period("W-SUN").dt.end_time.dt.normalize()
    )
    weekly_pivot = (
        weekly_frame.groupby(["week", "store_id"])["visits"]
        .sum(min_count=0)
        .unstack(fill_value=0)
    )
    weekly_pivot.columns = [str(int(col)) for col in weekly_pivot.columns]
    weekly = []
    for week, row in weekly_pivot.iterrows():
        item = {"week": json_date(week)}
        for sid in store_ids:
            item[sid] = int(row[sid]) if sid in weekly_pivot.columns else 0
        weekly.append(item)

    results = {
        "meta": {
            "period": [json_date(data["date"].min()), json_date(data["date"].max())],
            "holdout": [json_date(TEST_START), json_date(data["date"].max())],
            "stores": {
                str(int(row.store_id)): row.store_location
                for row in stores.itertuples(index=False)
            },
            "models": MODELS,
            "best_ml": BEST,
            "baseline": NAIVE_NAME,
            "safety_default": 0.1,
            "features": FEATURES,
        },
        "facts": facts,
        "metrics": {
            "cv": [],
            "holdout_hourly": hourly_rows,
            "holdout_daily": daily_rows,
            "by_store": by_store,
            "by_peak": by_peak,
            "importance": importance,
            "labels": label_scores,
            "label_confusion": {"labels": LABELS, "matrix": confusion},
        },
        "eda": {"hourly_avg": hourly_avg, "weekly": weekly},
        "holdout_slots": {"columns": slot_columns, "rows": slots[slot_columns].values.tolist()},
        "category": {"rates": rates, "actual": actual_categories},
        "recipe": RECIPE,
    }

    # model produksi, dilatih di semua data
    booster = train_booster(model_data)
    booster.save_model(str(artifacts / "model.txt"))

    # forecast 1-7 Juli 2023 (kunjungan per jam dan label ramai/sepi)
    future = build_grid(stores, open_hours, FORECAST_START, FORECAST_END)
    extended = make_features(
        pd.concat(
            [hourly[["store_id", "store_location", "date", "hour", "visits"]], future],
            ignore_index=True,
        )
    )
    fc = extended[extended["date"] >= FORECAST_START].copy()
    fc["forecast"] = predict_visits(booster, fc)
    fc["label"] = label_hours(fc, "forecast", group_by_week=False)
    fc["store"] = fc["store_id"].astype(int).astype(str)
    fc["day"] = fc["date"].dt.strftime("%a %d %b")
    results["forecast_july"] = {
        "period": [json_date(FORECAST_START), json_date(FORECAST_END)],
        "columns": ["store", "date", "hour", "forecast", "label"],
        "rows": [
            [r.store, json_date(r.date), int(r.hour), round(float(r.forecast), 1), r.label]
            for r in fc.sort_values(["store_id", "date", "hour"]).itertuples(index=False)
        ],
    }
    csv_out = fc[["store_location", "date", "day", "hour", "forecast", "label"]].copy()
    csv_out["forecast"] = csv_out["forecast"].round(1)
    csv_out.to_csv(artifacts / "forecast_2023-07-01_to_07.csv", index=False)

    history = [
        [int(row.store_id), json_date(row.date), int(row.hour), int(row.visits)]
        for row in obs.sort_values(["store_id", "date", "hour"]).itertuples(index=False)
    ]
    meta = {
        "trained_until": json_date(data["date"].max()),
        "features": FEATURES,
        "stores": results["meta"]["stores"],
        "open_hours": open_hours,
        "history": history,
        "rates": rates,
        "recipe": RECIPE,
        "history_days": int(data["date"].nunique()),
    }
    with open(artifacts / "meta.json", "w") as fh:
        json.dump(meta, fh, separators=(",", ":"))

    browser_meta = {
        "trained_until": meta["trained_until"],
        "features": FEATURES,
        "stores": meta["stores"],
        "open_hours": open_hours,
        "rates": rates,
        "recipe": RECIPE,
    }
    with open(web / "src" / "model.json", "w") as fh:
        json.dump(browser_meta, fh, separators=(",", ":"))
    with open(web / "src" / "results.json", "w") as fh:
        json.dump(results, fh, separators=(",", ":"))

    print("\nHoldout hourly (June 2023):")
    for row in hourly_rows:
        print(
            f"  {row['Model']:<34} MAE {row['MAE']:.3f}  RMSE {row['RMSE']:.3f}"
            f"  WAPE {row['WAPE'] * 100:.2f}%"
        )
    print("\nLabel ramai/sepi (accuracy, macro F1):")
    for m, v in sorted(label_scores.items(), key=lambda kv: -kv[1]["macro_F1"]):
        print(f"  {m:<34} acc {v['accuracy']:.3f}  F1 {v['macro_F1']:.3f}")
    print("\nDaily totals:")
    for row in daily_rows:
        print(
            f"  {row['Model']:<34} MAE {row['MAE']:.3f}  WAPE {row['WAPE'] * 100:.2f}%"
        )
    print(
        f"\nSaved model ({results['meta']['stores']}) -> {artifacts / 'model.txt'}"
    )
    print(f"Evaluation -> {web / 'src' / 'results.json'}")
    print(f"Browser metadata -> {web / 'src' / 'model.json'}")


if __name__ == "__main__":
    main()
