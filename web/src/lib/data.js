import R from '../results.json'

export const results = R
export const meta = R.meta
export const facts = R.facts
export const STORES = R.meta.stores // { "3": "Astoria", ... }
export const STORE_IDS = Object.keys(STORES)
export const MODELS = R.meta.models
export const BASELINE = R.meta.baseline
export const BEST = R.meta.best_ml

export const MODEL_LABEL = {
  'LightGBM (Poisson)': 'LightGBM (Poisson)',
  'Random Forest': 'Random Forest',
  'Rata-rata historis (baseline)': 'Historical mean (baseline)',
  'Seasonal naive (baseline)': 'Seasonal naive (baseline)',
  'LightGBM + hari libur': 'LightGBM + holidays',
  Prophet: 'Prophet',
  'Prophet (refit mingguan)': 'Prophet (weekly refit)',
  'Rata-rata 4 minggu (baseline)': '4-week mean (baseline)',
}
export const MODEL_COLOR = {
  actual: '#231f20',
  'LightGBM (Poisson)': '#0f766e',
  'Random Forest': '#fa7267',
  'Rata-rata historis (baseline)': '#b98019',
  'Seasonal naive (baseline)': '#8a8a8a',
  'LightGBM + hari libur': '#0ea5e9',
  Prophet: '#7c3aed',
  'Prophet (refit mingguan)': '#c084fc',
  'Rata-rata 4 minggu (baseline)': '#6b7280',
}
export const MODEL_DASH = {
  'Rata-rata 4 minggu (baseline)': '5 4',
  'Rata-rata historis (baseline)': '5 4',
  'Seasonal naive (baseline)': '5 4',
}
export const STORE_COLOR = { 3: '#0f766e', 5: '#0ea5e9', 8: '#fa7267' }
export const label = (m) => MODEL_LABEL[m] ?? m

export const ING_LABEL = {
  biji_kopi_g: 'Coffee beans (g)',
  susu_ml: 'Milk (ml)',
  teh_g: 'Tea (g)',
  cokelat_g: 'Chocolate (g)',
  roti_unit: 'Bakery items (units)',
  sirup_ml: 'Syrup (ml)',
}

const cols = R.holdout_slots.columns
export const SLOTS = R.holdout_slots.rows.map((r) =>
  Object.fromEntries(cols.map((c, i) => [c, r[i]])),
)
export const DATES = [...new Set(SLOTS.map((s) => s.date))].sort()
export const HOURS = Array.from({ length: 15 }, (_, i) => i + 6)

const rateIdx = new Map()
for (const [s, h, cat, rate] of R.category.rates) {
  const k = `${s}|${h}`
  if (!rateIdx.has(k)) rateIdx.set(k, [])
  rateIdx.get(k).push([cat, rate])
}
const actIdx = new Map()
for (const [s, d, h, cat, qty] of R.category.actual) {
  const k = `${s}|${d}|${h}`
  if (!actIdx.has(k)) actIdx.set(k, [])
  actIdx.get(k).push([cat, qty])
}

export const CATEGORIES = [...new Set(R.category.rates.map((r) => r[2]))].sort()
export const INGREDIENTS = [
  ...new Set(Object.values(R.recipe).flatMap((o) => Object.keys(o))),
]

export function defaultRecipe() {
  const out = {}
  for (const c of CATEGORIES) {
    out[c] = {}
    for (const i of INGREDIENTS) out[c][i] = R.recipe[c]?.[i] ?? 0
  }
  return out
}

// Ubah prediksi kunjungan jadi kebutuhan bahan per toko per hari.
export function ingredientRows(recipe) {
  const rows = new Map()
  const get = (s, d, i) => {
    const k = `${s}|${d}|${i}`
    let r = rows.get(k)
    if (!r) {
      r = {
        store: s,
        date: d,
        ing: i,
        actual: 0,
        pred: Object.fromEntries(MODELS.map((m) => [m, 0])),
      }
      rows.set(k, r)
    }
    return r
  }
  for (const slot of SLOTS) {
    const s = String(slot.store)
    for (const [cat, rate] of rateIdx.get(`${s}|${slot.hour}`) ?? []) {
      const rec = recipe[cat]
      if (!rec) continue
      for (const ing of INGREDIENTS) {
        const coef = Number(rec[ing]) || 0
        if (!coef) continue
        const r = get(s, slot.date, ing)
        for (const m of MODELS) r.pred[m] += slot[m] * rate * coef
      }
    }
    for (const [cat, qty] of actIdx.get(`${s}|${slot.date}|${slot.hour}`) ?? []) {
      const rec = recipe[cat]
      if (!rec) continue
      for (const ing of INGREDIENTS) {
        const coef = Number(rec[ing]) || 0
        if (!coef) continue
        get(s, slot.date, ing).actual += qty * coef
      }
    }
  }
  return [...rows.values()]
}

export function simulate(rows, ing, store, safety) {
  const f = rows.filter((r) => r.ing === ing && (store === 'all' || r.store === store))
  const total = f.reduce((a, r) => a + r.actual, 0)
  return Object.fromEntries(
    MODELS.map((m) => {
      let short = 0
      let waste = 0
      for (const r of f) {
        const stock = r.pred[m] * (1 + safety)
        short += Math.max(0, r.actual - stock)
        waste += Math.max(0, stock - r.actual)
      }
      return [m, { stockout: total ? (100 * short) / total : 0, waste: total ? (100 * waste) / total : 0 }]
    }),
  )
}

export function downloadCsv(filename, header, rows) {
  const esc = (v) => (typeof v === 'string' && v.includes(',') ? `"${v}"` : v)
  const text = [header.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const fmt = (x, d = 0) =>
  x === null || x === undefined || Number.isNaN(x)
    ? '–'
    : Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
export const pct = (x, d = 1) => `${fmt(x * 100, d)}%`
