# Backend

Service FastAPI yang menjalankan model prediksi kunjungan.

## Menjalankan

```bash
uv sync
uv run uvicorn main:app --reload --port 8000
```

Model sudah ada di `artifacts/`. Untuk melatih ulang:

```bash
uv run python train.py
```

## File

- `main.py`: endpoint `/api/health`, `/api/meta`, `/api/forecast`, `/api/backtest`. Kalau frontend
  sudah di-build, folder `../web/dist` ikut disajikan di `/`.
- `service.py`: menggabungkan riwayat dengan data unggahan, membuat tabel toko x tanggal x jam, lalu
  menjalankan model.
- `pipeline.py`: pembuatan fitur dan perhitungan metrik.
- `train.py`: melatih model, menghitung evaluasi, dan menyimpan hasilnya.

## Environment variable

| Variabel | Default | Fungsi |
| --- | --- | --- |
| `FNB_ARTIFACTS` | `backend/artifacts` | Lokasi `model.txt` dan `meta.json` |
| `FNB_WEB_DIST` | `web/dist` | Lokasi hasil build frontend |
| `FNB_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Origin yang diizinkan |

Folder `artifacts/` sengaja ikut disimpan supaya service bisa langsung jalan. Hapus isinya dan
jalankan `train.py` kalau ingin membuatnya ulang.
