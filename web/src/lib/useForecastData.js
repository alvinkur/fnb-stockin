import { useEffect, useState } from 'react'
import { fetchBacktest, fetchForecast } from './api'
import { historyFromActual } from './forecast'

const LS = 'fnb_uploads_v1'

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS) ?? '[]')
    return raw.map((u) => ({ ...u, visits: new Map(u.visits) }))
  } catch {
    return []
  }
}

function save(uploads) {
  try {
    localStorage.setItem(LS, JSON.stringify(uploads.map((u) => ({ ...u, visits: [...u.visits] }))))
  } catch {
    /* storage penuh atau diblokir: data tetap jalan di sesi ini */
  }
}

// Hook utama: unggahan -> kirim ke server ML -> dapat prediksi + backtest.
// Riwayat bawaan dan semua perhitungan model ada di backend/.
export function useForecastData(horizon = 7) {
  const [uploads, setUploads] = useState(load)
  const [fc, setFc] = useState(null)
  const [bt, setBt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadCount, setReloadCount] = useState(0)

  // ubah daftar unggahan sekaligus simpan ke localStorage
  const update = (fn) => {
    setUploads((prev) => {
      const next = fn(prev)
      save(next)
      return next
    })
  }

  const addUpload = (u) => update((p) => [...p, { ...u, at: new Date().toISOString() }])
  const removeUpload = (i) => update((p) => p.filter((_, j) => j !== i))
  const clearUploads = () => update(() => [])
  const reload = () => setReloadCount((n) => n + 1)

  // Kirim hanya kunjungan hasil unggahan; riwayat dasar sudah ada di server.
  // Formatnya: [toko, tanggal, jam, kunjungan]
  const visits = []
  for (const upload of uploads) {
    for (const [key, value] of upload.visits) {
      const [store, date, hour] = key.split('|')
      visits.push([store, date, Number(hour), Number(value)])
    }
  }
  const visitsKey = JSON.stringify(visits)

  // ambil prediksi dari server tiap unggahan berubah
  useEffect(() => {
    const visits = JSON.parse(visitsKey)
    let cancelled = false
    async function getData() {
      setLoading(true)
      setError(null)
      try {
        const fcData = await fetchForecast(visits, horizon)
        const btData = visits.length ? await fetchBacktest(visits) : null
        if (cancelled) return
        setFc(fcData)
        setBt(btData)
      } catch (err) {
        if (cancelled) return
        setError(err.message || 'Failed to reach the ML server.')
      }
      if (!cancelled) setLoading(false)
    }

    getData()
    // kalau komponen unmount atau data berubah lagi, abaikan hasil yang lama
    return () => {
      cancelled = true
    }
  }, [visitsKey, horizon, reloadCount])

  const hist = historyFromActual(fc?.actual)

  return { uploads, addUpload, removeUpload, clearUploads, hist, fc, bt, loading, error, reload }
}
