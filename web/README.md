# F&B Traffic Forecast (web)

Dashboard untuk pemilik kedai. Vite + React + Tailwind + Recharts. Prediksi dihitung oleh backend
FastAPI (`../backend`), bukan di browser.

## Menjalankan

Backend harus hidup lebih dulu:

```bash
cd ../backend
uv run uvicorn main:app --reload --port 8000
```

Lalu frontend:

```bash
npm install
npm run dev          # http://localhost:5173, /api diproxy ke :8000
npm run build        # hasil di dist/, disajikan backend di http://127.0.0.1:8000/
```

Jika backend tidak terjangkau, aplikasi menampilkan layar "ML server is not connected yet" beserta
perintah untuk menjalankannya. `VITE_API_URL` bisa diisi bila API berada di host lain.

## Halaman

- Dashboard: prediksi besok, jam tersibuk, 7 hari ke depan, saran tindakan, akurasi
- Prediksi: tabel jam x tanggal per toko, unduh CSV
- Bahan baku: daftar siapkan stok dari prediksi + resep (bisa diedit), salin ke WhatsApp
- Data baru: unggah CSV transaksi, backtest pada data baru, ringkasan dikirim ke server
- Model evaluation: pola permintaan dan hasil holdout (`src/results.json`)

## Data baru

CSV dengan kolom `transaction_date` (dd-mm-yyyy), `transaction_time`, `store_id` (3, 5, 8).
File diparsing di browser menjadi kunjungan unik per toko-jam; hanya array `[store, tanggal, jam,
kunjungan]` yang dikirim ke `/api/forecast` dan `/api/backtest`. Unggahan disimpan di localStorage
browser dan menimpa riwayat pada tanggal yang sama.

## Melatih ulang / mengganti model

```bash
cd ../backend
uv run python train.py
```

`train.py` melatih LightGBM dan Random Forest, menulis
`backend/artifacts/model.txt` + `meta.json` untuk API, serta `src/results.json` dan `src/model.json`
(metadata saja, tanpa pohon) untuk halaman statis. Restart server setelah training.

`src/lib/forecast.js` hanya berisi utilitas tanggal, parser CSV, agregasi, dan perencanaan bahan;
tidak ada evaluasi model di browser.
