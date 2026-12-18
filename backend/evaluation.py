"""Fungsi evaluasi dan model pembanding yang dipakai bersama oleh train.py
dan forecasting.ipynb, supaya logikanya hanya ada di satu tempat."""

import numpy as np
import pandas as pd

LABELS = ["sepi", "normal", "ramai"]


def label_hours(frame, column, group_by_week=True):
    """Beri label sepi/normal/ramai dari peringkat per toko (dan per minggu)."""
    groups = [frame["store_id"]]
    if group_by_week:
        groups.append(frame["date"].dt.to_period("W"))
    rank = frame.groupby(groups)[column].rank(pct=True)
    return np.select([rank <= 0.25, rank > 0.75], ["sepi", "ramai"], default="normal")


def to_ds(frame):
    """Tanggal + jam jadi satu timestamp untuk Prophet."""
    return frame["date"] + pd.to_timedelta(frame["hour"], unit="h")


def prophet_frame(frame):
    return pd.DataFrame({"ds": to_ds(frame), "y": frame["visits"]})


def fit_prophet(history):
    # import di sini supaya service API tidak perlu memuat Prophet
    import logging

    from prophet import Prophet

    logging.getLogger("cmdstanpy").disabled = True
    logging.getLogger("prophet").setLevel(logging.WARNING)
    model = Prophet(
        daily_seasonality=True,
        weekly_seasonality=True,
        yearly_seasonality=False,
        seasonality_mode="multiplicative",
    )
    model.add_country_holidays(country_name="US")
    model.fit(history)
    return model
