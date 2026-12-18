// Metadata model + utilitas data di sisi browser.
// Prediksi kunjungan TIDAK dihitung di sini: frontend memanggil backend FastAPI
// (lihat lib/api.js), yang menjalankan LightGBM dari pipeline notebook repo.
import M from '../model.json'

export const model = M
export const STORES = M.stores // { "3": "Astoria", ... }
export const STORE_IDS = Object.keys(M.stores)
export const OPEN_HOURS = M.open_hours // { "3": [7,8,...] }
export const TRAINED_UNTIL = M.trained_until
export const REQUIRED_COLUMNS = ['transaction_date', 'transaction_time', 'store_id']

// Tanggal (pakai UTC supaya tidak kena zona waktu)
const toDate = (s) => new Date(`${s}T00:00:00Z`)
export const addDays = (s, n) => {
  const d = toDate(s)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const diffDays = (a, b) => Math.round((toDate(a) - toDate(b)) / 86400000)
export const dowOf = (s) => (toDate(s).getUTCDay() + 6) % 7 // Senin = 0, sama dengan pandas
export const DAY_ID = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const fmtDate = (s, long = false) =>
  toDate(s).toLocaleDateString('en-US', {
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'short',
    timeZone: 'UTC',
  })

const key = (s, d, h) => `${s}|${d}|${h}`

// CSV
export function parseCsv(text) {
  const rows = []
  let row = []
  let cur = ''
  let q = false
  const src = text.replace(/^﻿/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cur += '"'
          i++
        } else q = false
      } else cur += c
    } else if (c === '"') q = true
    else if (c === ',') {
      row.push(cur)
      cur = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cur)
      cur = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else cur += c
  }
  if (cur !== '' || row.length) {
    row.push(cur)
    rows.push(row)
  }
  return rows
}

function normDate(v) {
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

// Mengembalikan { error } atau ringkasan + `visits` (Map key -> kunjungan, semua jam buka terisi).
export function parseTransactions(text) {
  const rows = parseCsv(text)
  if (rows.length < 2) return { error: 'The file is empty or has no data rows.' }
  const head = rows[0].map((h) => h.trim().toLowerCase())
  const missing = REQUIRED_COLUMNS.filter((c) => !head.includes(c))
  if (missing.length) return { error: `Required columns not found: ${missing.join(', ')}.` }
  const ix = Object.fromEntries(REQUIRED_COLUMNS.map((c) => [c, head.indexOf(c)]))

  const seen = new Map() // toko|tanggal|jam -> Set(timestamp unik)
  const unknownStores = new Set()
  let bad = 0
  let outsideHours = 0
  let used = 0
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    const date = normDate(r[ix.transaction_date])
    const time = String(r[ix.transaction_time] ?? '').trim()
    const hour = parseInt(time.split(':')[0], 10)
    const store = String(r[ix.store_id] ?? '').trim()
    if (!date || Number.isNaN(hour) || !store) {
      bad++
      continue
    }
    if (!STORES[store]) {
      unknownStores.add(store)
      continue
    }
    if (!OPEN_HOURS[store].includes(hour)) {
      outsideHours++
      continue
    }
    const k = key(store, date, hour)
    if (!seen.has(k)) seen.set(k, new Set())
    seen.get(k).add(time)
    used++
  }
  if (!used) return { error: 'No usable rows found (check the date/time format and store_id).' }

  // kunjungan = timestamp unik per toko-jam; jam buka tanpa transaksi = 0
  const days = new Set()
  for (const k of seen.keys()) {
    const [s, d] = k.split('|')
    days.add(`${s}|${d}`)
  }
  const visits = new Map()
  const dates = []
  for (const sd of days) {
    const [s, d] = sd.split('|')
    dates.push(d)
    for (const h of OPEN_HOURS[s]) visits.set(key(s, d, h), seen.get(key(s, d, h))?.size ?? 0)
  }
  dates.sort()
  return {
    visits,
    rows: rows.length - 1,
    used,
    bad,
    outsideHours,
    unknownStores: [...unknownStores],
    from: dates[0],
    to: dates[dates.length - 1],
    stores: [...new Set([...days].map((x) => x.split('|')[0]))],
  }
}

// Map kunjungan dari respons API (7 hari terakhir) dipakai untuk grafik "minggu lalu".
export function historyFromActual(actual) {
  const hist = new Map()
  for (const [s, d, h, v] of actual ?? []) hist.set(key(s, d, h), v)
  return hist
}

export function lastDateOf(hist) {
  let last = ''
  for (const k of hist.keys()) {
    const d = k.split('|')[1]
    if (d > last) last = d
  }
  return last
}

// Ringkasan
export const sel = (rows, store) => (store === 'all' ? rows : rows.filter((r) => r.store === store))

export function dailyTotals(rows, store) {
  const m = new Map()
  for (const r of sel(rows, store)) {
    const e = m.get(r.date) ?? { date: r.date, total: 0, ahead: r.ahead }
    e.total += r.pred
    m.set(r.date, e)
  }
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export function hourlyTotals(rows, store, date) {
  const m = new Map()
  for (const r of sel(rows, store)) {
    if (r.date !== date) continue
    m.set(r.hour, (m.get(r.hour) ?? 0) + r.pred)
  }
  return [...m.entries()].map(([hour, pred]) => ({ hour, pred })).sort((a, b) => a.hour - b.hour)
}

// Total/jam nyata pada satu hari (dari riwayat 7 hari yang dikirim API)
export function actualHourly(hist, store, date) {
  const out = new Map()
  for (const s of store === 'all' ? STORE_IDS : [store]) {
    for (const h of OPEN_HOURS[s]) {
      const v = hist.get(key(s, date, h))
      if (v !== undefined) out.set(h, (out.get(h) ?? 0) + v)
    }
  }
  return out
}

export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + f(x), 0)

// Bahan baku
const rateIdx = new Map()
for (const [s, h, cat, rate] of M.rates) {
  const k = `${s}|${h}`
  if (!rateIdx.has(k)) rateIdx.set(k, [])
  rateIdx.get(k).push([cat, rate])
}
export const CATEGORIES = Object.keys(M.recipe)
export const INGREDIENTS = [...new Set(Object.values(M.recipe).flatMap((o) => Object.keys(o)))]
export const ING_LABEL = {
  biji_kopi_g: ['Coffee beans', 'g'],
  susu_ml: ['Milk', 'ml'],
  teh_g: ['Tea', 'g'],
  cokelat_g: ['Chocolate', 'g'],
  roti_unit: ['Bakery items', 'pcs'],
  sirup_ml: ['Syrup', 'ml'],
}
export function defaultRecipe() {
  const out = {}
  for (const c of CATEGORIES) {
    out[c] = {}
    for (const i of INGREDIENTS) out[c][i] = M.recipe[c]?.[i] ?? 0
  }
  return out
}

// Kebutuhan bahan per tanggal (dan per jam) untuk satu toko / semua toko.
export function ingredientNeed(rows, recipe, store, date) {
  const need = Object.fromEntries(INGREDIENTS.map((i) => [i, 0]))
  const items = {}
  for (const r of sel(rows, store)) {
    if (r.date !== date) continue
    for (const [cat, rate] of rateIdx.get(`${r.store}|${r.hour}`) ?? []) {
      const q = r.pred * rate
      items[cat] = (items[cat] ?? 0) + q
      for (const i of INGREDIENTS) need[i] += q * (Number(recipe[cat]?.[i]) || 0)
    }
  }
  return { need, items }
}

// Util
export function downloadCsv(filename, header, rows) {
  const esc = (v) => (typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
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

export const SAMPLE_CSV = [
  'transaction_id,transaction_date,transaction_time,store_id,store_location,product_category,transaction_qty',
  '1,01-07-2023,07:12:45,3,Astoria,Coffee,1',
  '2,01-07-2023,07:12:45,3,Astoria,Bakery,2',
  '3,01-07-2023,08:03:10,5,Lower Manhattan,Tea,1',
].join('\n')
