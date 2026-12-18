import { useState } from 'react'
import { ComposedChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts'
import { Section, Card } from './ui'
import { AX, TT, LG, GRID } from '../lib/theme'
import {
  STORES, TRAINED_UNTIL, SAMPLE_CSV, parseTransactions, lastDateOf, diffDays,
  fmt, fmtDate, pct, downloadCsv,
} from '../lib/forecast'

export default function DataUpload({ data, setTab }) {
  const { uploads, addUpload, removeUpload, clearUploads, hist, bt } = data
  const [preview, setPreview] = useState(null)
  const [drag, setDrag] = useState(false)

  const read = async (file) => {
    if (!file) return
    const text = await file.text()
    setPreview({ name: file.name, ...parseTransactions(text) })
  }

  const getGap = () => {
    if (!preview?.visits) return 0
    const last = lastDateOf(hist)
    return Math.max(0, diffDays(preview.from, last) - 1)
  }
  const gap = getGap()

  const apply = () => {
    addUpload({ name: preview.name, rows: preview.rows, from: preview.from, to: preview.to, visits: preview.visits })
    setPreview(null)
    setTab('dashboard')
  }

  const getChart = () => {
    if (!bt) return []
    const by = new Map()
    for (const r of bt.rows) {
      const e = by.get(r.date) ?? { date: r.date, actual: 0, pred: 0 }
      e.actual += r.actual
      e.pred += r.pred
      by.set(r.date, e)
    }
    return [...by.values()].sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({
      label: fmtDate(e.date),
      Actual: e.actual,
      Forecast: Math.round(e.pred),
    }))
  }
  const chart = getChart()

  return (
    <Section
      id="data"
      title="Latest sales data"
      subtitle="Upload a transaction export from the register (CSV). The file is processed in the browser into visits per store-hour, then a summary is sent to the ML server for forecasting."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="1. Choose a CSV file">
          <label
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              read(e.dataTransfer.files[0])
            }}
            className={`flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-10 text-center text-sm transition ${
              drag
                ? 'border-cc-blue bg-cc-blue-soft'
                : 'border-ink-300 bg-cloud hover:border-cc-blue hover:bg-cc-blue-soft'
            }`}
          >
            <span className="font-semibold text-charcoal">Drag a file here, or click to choose one</span>
            <span className="text-xs text-ink-400">.csv format</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => read(e.target.files[0])} />
          </label>

          <div className="mt-4 space-y-1.5 text-xs leading-relaxed text-steel">
            <p>
              <b className="font-semibold text-charcoal">Required columns:</b> transaction_date (dd-mm-yyyy), transaction_time (hh:mm:ss),
              store_id.
            </p>
            <p>
              <b className="font-semibold text-charcoal">Recognized stores:</b>{' '}
              {Object.entries(STORES).map(([id, n]) => `${id} = ${n}`).join(', ')}.
            </p>
            <p>Upload complete days (through store closing). Incomplete days will make forecasts too low.</p>
            <p>A new upload for the same date replaces the older upload.</p>
          </div>
          <button
            type="button"
            onClick={() => downloadCsv('sample_transactions.csv', SAMPLE_CSV.split('\n')[0].split(','), SAMPLE_CSV.split('\n').slice(1).map((l) => l.split(',')))}
            className="mt-3 text-xs font-semibold text-cc-blue underline underline-offset-2 hover:text-cc-blue-700"
          >
            Download sample format
          </button>
        </Card>

        <Card title="2. Review and apply">
          {!preview && <p className="text-sm text-steel">No file selected yet.</p>}
          {preview?.error && <p className="text-sm font-medium text-risk-danger">{preview.error}</p>}
          {preview?.visits && (
            <div className="space-y-3 text-sm text-ink-700">
              <p>
                <b className="font-semibold text-charcoal">{preview.name}</b>: {fmt(preview.rows)} rows, {fmtDate(preview.from)} – {fmtDate(preview.to)},{' '}
                {preview.stores.map((s) => STORES[s]).join(', ')}.
              </p>
              <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-steel">
                <li>{fmt(preview.used)} rows used.</li>
                {preview.bad > 0 && <li className="text-risk-warn">{fmt(preview.bad)} rows skipped (unreadable date/hour).</li>}
                {preview.outsideHours > 0 && (
                  <li className="text-risk-warn">
                    {fmt(preview.outsideHours)} rows skipped because they fall outside the opening hours the model learned.
                  </li>
                )}
                {preview.unknownStores.length > 0 && (
                  <li className="text-risk-warn">
                    Unknown store_id skipped: {preview.unknownStores.join(', ')}. The model has not been trained for this store.
                  </li>
                )}
                {gap > 0 && (
                  <li className="text-risk-warn">
                    There {gap === 1 ? 'is' : 'are'} {gap} empty {gap === 1 ? 'day' : 'days'} between the latest data ({fmtDate(lastDateOf(hist))}) and this file. Lags for those days
                    are filled from available data, so accuracy drops.
                  </li>
                )}
                {preview.from <= TRAINED_UNTIL && (
                  <li>Dates through {fmtDate(TRAINED_UNTIL)} are already in the sample data and will be replaced.</li>
                )}
              </ul>
              <button
                type="button"
                onClick={apply}
                className="min-h-11 rounded-full bg-cc-blue px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-cc-blue-700"
              >
                Apply and generate forecast
              </button>
            </div>
          )}
        </Card>
      </div>

      <Card title="Data currently in use" className="mt-4">
        {uploads.length === 0 ? (
          <p className="text-sm text-steel">
            Built-in sample data (Jan 1 – {fmtDate(TRAINED_UNTIL)}). No uploads yet.
          </p>
        ) : (
          <div className="space-y-2 text-sm">
            {uploads.map((u, i) => (
              <div key={u.at} className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0">
                <span className="text-ink-700">
                  {u.name} · {fmtDate(u.from)} – {fmtDate(u.to)} · {fmt(u.rows)} rows
                </span>
                <button type="button" onClick={() => removeUpload(i)} className="text-xs font-semibold text-risk-danger hover:underline">
                  Remove
                </button>
              </div>
            ))}
            <button type="button" onClick={clearUploads} className="text-xs font-semibold text-cc-blue hover:underline">
              Back to sample data
            </button>
          </div>
        )}
      </Card>

      {bt && (
        <Card title="Model accuracy on your new data" className="mt-4">
          <p className="mb-3 text-sm leading-relaxed text-ink-700">
            For {bt.days.length} days after {fmtDate(TRAINED_UNTIL)}, the model forecast each hour using the previous
            day&apos;s data. On average it was off by <b className="font-semibold text-cc-green">±{pct(bt.wape, 0)}</b> (MAE {fmt(bt.mae, 1)} visits/hour)
            {bt.naiveWape !== null && <>, while raw last-week numbers were off by ±{pct(bt.naiveWape, 0)}</>}.
          </p>
          <div className="h-64">
            <ResponsiveContainer>
              <ComposedChart data={chart}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" {...AX} />
                <YAxis {...AX} />
                <Tooltip {...TT} />
                <Legend {...LG} />
                <Line dataKey="Actual" stroke="#231f20" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line dataKey="Forecast" stroke="#0f766e" dot={false} strokeWidth={2} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-400">
            The model was trained through {fmtDate(TRAINED_UNTIL)}, so these results are a pure test on data it has
            never seen. The model is not retrained with new data. If accuracy drops, retrain with{' '}
            <code className="rounded bg-ink-50 px-1 py-0.5 text-ink-700">cd backend &amp;&amp; uv run python train.py</code>.
          </p>
        </Card>
      )}
    </Section>
  )
}
