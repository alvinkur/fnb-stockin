"""Buat CSV dummy untuk tab Upload. Pola jam/hari diambil dari fnb_dataset.csv (Mei-Jun 2023)."""
import csv, random
import pandas as pd

OPEN = {3: range(7, 20), 5: range(6, 19), 8: range(6, 20)}
df = pd.read_csv("fnb_dataset.csv", usecols=["transaction_date", "transaction_time", "store_id"])
df["date"] = pd.to_datetime(df["transaction_date"], format="%d-%m-%Y")
df["hour"] = df["transaction_time"].str[:2].astype(int)
df = df[df["date"] >= "2023-06-01"].drop_duplicates(["store_id", "date", "transaction_time"])
v = df.groupby(["store_id", "date", "hour"]).size().reset_index(name="n")
v["dow"] = v["date"].dt.dayofweek
base = v.groupby(["store_id", "dow", "hour"])["n"].mean()

def make(path, start, days, factor, seed):
    rnd = random.Random(seed)
    rows, tid = [], 1
    for d in pd.date_range(start, periods=days):
        for s, hours in OPEN.items():
            for h in hours:
                mean = base.get((s, d.dayofweek, h), 5) * factor(d)
                n = max(0, round(rnd.gauss(mean, mean ** 0.5)))
                secs = rnd.sample(range(3600), min(n, 3600))
                for sec in sorted(secs):
                    rows.append([tid, d.strftime("%d-%m-%Y"), f"{h:02d}:{sec // 60:02d}:{sec % 60:02d}", s])
                    tid += 1
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["transaction_id", "transaction_date", "transaction_time", "store_id"])
        w.writerows(rows)
    print(path, len(rows), "rows")

make("dummy/dummy_normal_1-14_jul_2023.csv", "2023-07-01", 14, lambda d: 1.0, 1)
make("dummy/dummy_ramai_1-14_jul_2023.csv", "2023-07-01", 14, lambda d: 1.5, 2)
make("dummy/dummy_lanjut_des_2026.csv", "2026-12-01", 14, lambda d: 1.1, 3)
