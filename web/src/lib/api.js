// Klien API untuk layanan ML FastAPI (backend/).
// Di mode dev, Vite mem-proxy /api ke http://127.0.0.1:8000.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!response.ok) {
    let detail = `HTTP ${response.status}`
    try {
      const body = await response.json()
      if (body?.detail) detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      // responsnya bukan JSON, pakai pesan HTTP saja
    }
    throw new Error(detail)
  }
  return response.json()
}

export const fetchForecast = (visits, days) =>
  request('/api/forecast', {
    method: 'POST',
    body: JSON.stringify({ visits, days }),
  })

export const fetchBacktest = (visits) =>
  request('/api/backtest', {
    method: 'POST',
    body: JSON.stringify({ visits }),
  })
