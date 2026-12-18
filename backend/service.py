"""Layanan prediksi: gabungkan kunjungan unggahan dengan riwayat training,
bangun fitur, lalu jalankan model LightGBM. Logika fitur ada di pipeline.py."""

import json
from pathlib import Path

import lightgbm as lgb
import pandas as pd

from pipeline import build_grid, make_features, predict_visits, safe_mae, safe_wape


class ForecastService:
    def __init__(self, artifacts):
        artifacts = Path(artifacts)

        # load model dan metadata hasil training
        self.booster = lgb.Booster(model_file=str(artifacts / "model.txt"))
        with open(artifacts / "meta.json") as f:
            self.meta = json.load(f)

        self.store_ids = [int(s) for s in self.meta["stores"]]
        self.stores = pd.DataFrame(
            [
                {"store_id": int(sid), "store_location": name}
                for sid, name in self.meta["stores"].items()
            ]
        ).sort_values("store_id")

        self.open_hours = self.meta["open_hours"]
        self.trained_until = pd.Timestamp(self.meta["trained_until"])
        self.features = self.meta["features"]
        self.recipe = self.meta["recipe"]
        self.rates = self.meta["rates"]

        # riwayat kunjungan dari data training
        self.history = pd.DataFrame(
            self.meta["history"], columns=["store_id", "date", "hour", "visits"]
        )
        self.history["store_id"] = self.history["store_id"].astype(int)
        self.history["date"] = pd.to_datetime(self.history["date"])
        self.history["hour"] = self.history["hour"].astype(int)
        self.history["visits"] = self.history["visits"].astype(float)
        self.history_days = int(self.meta.get("history_days", 0))

    def _upload_frame(self, visits):
        # kalau tidak ada unggahan, kembalikan tabel kosong
        if not visits:
            return pd.DataFrame(
                {
                    "store_id": pd.Series(dtype="int64"),
                    "date": pd.Series(dtype="datetime64[ns]"),
                    "hour": pd.Series(dtype="int64"),
                    "visits": pd.Series(dtype="float64"),
                }
            )
        if len(visits) > 200_000:
            raise ValueError("Payload terlalu besar (maksimal 200.000 baris kunjungan).")

        # ubah list jadi dataframe, lalu pastikan tipe tiap kolom benar
        frame = pd.DataFrame(visits, columns=["store_id", "date", "hour", "visits"])
        try:
            frame["store_id"] = frame["store_id"].astype(int)
            frame["date"] = pd.to_datetime(frame["date"], format="%Y-%m-%d")
            frame["hour"] = frame["hour"].astype(int)
            frame["visits"] = frame["visits"].astype(float)
        except (TypeError, ValueError) as err:
            raise ValueError(
                "Format baris harus [store_id, 'YYYY-MM-DD', jam, kunjungan]."
            ) from err

        # buang baris di luar jam buka toko
        allowed = pd.DataFrame(
            [
                (int(sid), int(hour))
                for sid, hours in self.open_hours.items()
                for hour in hours
            ],
            columns=["store_id", "hour"],
        )
        frame = frame.merge(allowed, on=["store_id", "hour"], how="inner")

        # kalau ada baris dobel, pakai yang terakhir
        frame = frame.drop_duplicates(["store_id", "date", "hour"], keep="last")
        return frame.reset_index(drop=True)

    def _combined(self, uploads):
        # gabung riwayat training dengan data unggahan
        combined = pd.concat([self.history, uploads], ignore_index=True)
        combined["date"] = pd.to_datetime(combined["date"])
        combined["store_id"] = combined["store_id"].astype(int)
        combined["hour"] = combined["hour"].astype(int)
        combined["visits"] = combined["visits"].astype(float)
        combined = combined.drop_duplicates(["store_id", "date", "hour"], keep="last")

        last = combined["date"].max()
        return combined, last

    def _panel(self, uploads, horizon):
        combined, last = self._combined(uploads)

        # bikin grid toko x tanggal x jam sampai beberapa hari ke depan
        start = combined["date"].min()
        end = last + pd.Timedelta(days=max(1, horizon))
        grid = build_grid(self.stores, self.open_hours, start, end)

        # tempel data asli ke grid, lalu hitung fiturnya
        panel = grid.merge(combined, on=["store_id", "date", "hour"], how="left")
        data = make_features(panel)
        return data, combined, last

    def forecast(self, visits, days=7):
        uploads = self._upload_frame(visits)
        data, combined, last = self._panel(uploads, days)

        # ambil baris untuk hari-hari yang mau diprediksi
        future = data[
            (data["date"] > last) & (data["date"] <= last + pd.Timedelta(days=days))
        ].copy()
        future["pred"] = predict_visits(self.booster, future)
        future["ahead"] = (future["date"] - last).dt.days
        future = future.sort_values(["date", "store_id", "hour"])

        rows = []
        for row in future.itertuples(index=False):
            rows.append(
                {
                    "store": str(int(row.store_id)),
                    "date": row.date.strftime("%Y-%m-%d"),
                    "hour": int(row.hour),
                    "pred": round(float(row.pred), 2),
                    "ahead": int(row.ahead),
                }
            )

        # data 7 hari terakhir, dipakai dashboard untuk membandingkan
        # besok dengan hari yang sama minggu lalu
        actual_start = last - pd.Timedelta(days=6)
        actual_frame = combined[
            (combined["date"] >= actual_start) & (combined["date"] <= last)
        ].sort_values(["date", "store_id", "hour"])

        actual = []
        for row in actual_frame.itertuples(index=False):
            actual.append(
                [
                    str(int(row.store_id)),
                    row.date.strftime("%Y-%m-%d"),
                    int(row.hour),
                    int(row.visits),
                ]
            )

        return {
            "last": last.strftime("%Y-%m-%d"),
            "trained_until": self.trained_until.strftime("%Y-%m-%d"),
            "days": days,
            "rows": rows,
            "actual": actual,
            "stores": self.meta["stores"],
            "open_hours": self.open_hours,
        }

    def backtest(self, visits):
        uploads = self._upload_frame(visits)
        if uploads.empty:
            return None

        data, _, last = self._panel(uploads, 1)

        # yang bisa dites: baris punya data asli dan tanggalnya setelah training
        candidates = data[
            data["visits"].notna() & (data["date"] > self.trained_until)
        ].copy()
        if candidates.empty:
            return None

        candidates["pred"] = predict_visits(self.booster, candidates)

        # pembanding sederhana: tebakan = kunjungan 7 hari lalu
        naive = candidates["lag_7d"]
        valid_naive = naive.notna()

        rows = []
        sorted_candidates = candidates.sort_values(["date", "store_id", "hour"])
        for row in sorted_candidates.itertuples(index=False):
            rows.append(
                {
                    "store": str(int(row.store_id)),
                    "date": row.date.strftime("%Y-%m-%d"),
                    "hour": int(row.hour),
                    "actual": int(row.visits),
                    "pred": round(float(row.pred), 2),
                }
            )

        wape = safe_wape(candidates["visits"], candidates["pred"])
        naive_wape = safe_wape(
            candidates.loc[valid_naive, "visits"], naive[valid_naive]
        )

        return {
            "rows": rows,
            "n": int(len(candidates)),
            "wape": round(wape, 4) if wape is not None else None,
            "mae": round(safe_mae(candidates["visits"], candidates["pred"]), 3),
            "naiveWape": round(naive_wape, 4) if naive_wape is not None else None,
            "days": sorted(candidates["date"].dt.strftime("%Y-%m-%d").unique()),
            "last": last.strftime("%Y-%m-%d"),
        }

    def public_meta(self):
        return {
            "model": "LightGBM (Poisson)",
            "trained_until": self.trained_until.strftime("%Y-%m-%d"),
            "features": self.features,
            "stores": self.meta["stores"],
            "open_hours": self.open_hours,
            "recipe": self.recipe,
            "rates": self.rates,
            "history_days": self.history_days,
        }
