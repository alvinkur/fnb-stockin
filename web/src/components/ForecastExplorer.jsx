import { useState } from 'react'
import {
  ComposedChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer,
} from 'recharts'
import { Section, Card, Field, Slider, ModelChecks, inputCls } from './ui'
import {
  SLOTS, DATES, HOURS, STORES, STORE_IDS, MODELS, BEST, BASELINE,
  MODEL_COLOR, MODEL_DASH, label, fmt, downloadCsv,
} from '../lib/data'
import { AX, TT, LG, GRID } from '../lib/theme'

const dayName = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export default function ForecastExplorer({ safety, setSafety }) {
  const [store, setStore] = useState(STORE_IDS[0])
  const [date, setDate] = useState('2023-06-20')
  const [selected, setSelected] = useState([BEST, BASELINE])
  const toggle = (m) =>
    setSelected((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))

  const getRows = () => {
    const slots = SLOTS.filter((s) => String(s.store) === store && s.date === date)
    const byHour = new Map(slots.map((s) => [s.hour, s]))
    return HOURS.filter((h) => byHour.has(h)).map((h) => ({ hour: h, ...byHour.get(h) }))
  }
  const rows = getRows()

  const getTotals = () => {
    const actual = rows.reduce((a, r) => a + r.actual, 0)
    return { actual, byModel: Object.fromEntries(MODELS.map((m) => [m, rows.reduce((a, r) => a + r[m], 0)])) }
  }
  const totals = getTotals()

  const chartData = HOURS.map((h) => rows.find((r) => r.hour === h) ?? { hour: h })

  const exportCsv = () =>
    downloadCsv(
      `forecast_${STORES[store].replace(/\W+/g, '_')}_${date}.csv`,
      ['hour', 'actual_visits', ...MODELS.map(label), `recommended_prep_${label(BEST)}`],
      rows.map((r) => [r.hour, r.actual, ...MODELS.map((m) => r[m].toFixed(2)), Math.ceil(r[BEST] * (1 + safety))]),
    )

  return (
    <Section
      id="forecast"
      title="Forecast explorer"
      subtitle="Pick a store and a day from the test period. Forecasts were made one day ahead using only information available the day before."
    >
      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Store">
            <select className={inputCls} value={store} onChange={(e) => setStore(e.target.value)}>
              {STORE_IDS.map((s) => (
                <option key={s} value={s}>{STORES[s]}</option>
              ))}
            </select>
          </Field>
          <Field label="Date (test period)">
            <select className={inputCls} value={date} onChange={(e) => setDate(e.target.value)}>
              {DATES.map((d) => (
                <option key={d} value={d}>{dayName(d)} 2023</option>
              ))}
            </select>
          </Field>
          <Slider label="Safety buffer" value={safety} onChange={setSafety} />
        </div>
        <div className="mt-4">
          <ModelChecks models={MODELS} selected={selected} onToggle={toggle} colors={MODEL_COLOR} labelFn={label} />
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card title="Visits per hour: actual vs forecast" className="lg:col-span-3">
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis {...AX} dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={12} />
                <YAxis {...AX} fontSize={12} />
                <Tooltip {...TT} labelFormatter={(h) => `${h}:00`} formatter={(v) => (v === undefined ? '–' : fmt(v, 1))} />
                <Legend {...LG} />
                <Line type="monotone" dataKey="actual" name="Actual" stroke={MODEL_COLOR.actual} strokeWidth={3} dot={{ r: 3 }} />
                {selected.map((m) => (
                  <Line key={m} type="monotone" dataKey={m} name={label(m)} stroke={MODEL_COLOR[m]} strokeWidth={2} strokeDasharray={MODEL_DASH[m]} dot={false} />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {rows.length === 0 && <p className="mt-2 text-sm text-ink-400">This store has no open hours on that date.</p>}
        </Card>

        <Card title="Day total" className="lg:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-400">
                <th className="pb-2 font-medium">Series</th>
                <th className="pb-2 text-right font-medium">Visits</th>
                <th className="pb-2 text-right font-medium">Error</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-line">
                <td className="py-2 font-medium">Actual</td>
                <td className="py-2 text-right">{fmt(totals.actual)}</td>
                <td className="py-2 text-right text-ink-400">–</td>
              </tr>
              {selected.map((m) => {
                const err = totals.actual ? (totals.byModel[m] - totals.actual) / totals.actual : 0
                return (
                  <tr key={m} className="border-t border-line">
                    <td className="py-2">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLOR[m] }} />
                      {label(m)}
                    </td>
                    <td className="py-2 text-right">{fmt(totals.byModel[m])}</td>
                    <td className={`py-2 text-right ${Math.abs(err) > 0.15 ? 'text-risk-warn' : 'text-steel'}`}>
                      {err >= 0 ? '+' : ''}{fmt(err * 100, 1)}%
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <button type="button" onClick={exportCsv} className="mt-4 rounded-full border border-ink-200 px-3 py-2 text-sm font-medium text-ink-700 hover:bg-cc-blue-soft">
            Download this day as CSV
          </button>
        </Card>
      </div>

      <Card title={`Hourly prep guide: ${label(BEST)} forecast + ${Math.round(safety * 100)}% buffer`} className="mt-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-400">
                <th className="pb-2 font-medium">Hour</th>
                <th className="pb-2 text-right font-medium">Forecast visits</th>
                <th className="pb-2 text-right font-medium">Prepare for</th>
                <th className="pb-2 text-right font-medium">Actual visits</th>
                <th className="pb-2 text-right font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const prep = Math.ceil(r[BEST] * (1 + safety))
                const short = r.actual - prep
                return (
                  <tr key={r.hour} className="border-t border-line">
                    <td className="py-1.5">{r.hour}:00</td>
                    <td className="py-1.5 text-right">{fmt(r[BEST], 1)}</td>
                    <td className="py-1.5 text-right font-medium">{prep}</td>
                    <td className="py-1.5 text-right">{r.actual}</td>
                    <td className={`py-1.5 text-right ${short > 0 ? 'text-risk-danger' : 'text-ink-400'}`}>
                      {short > 0 ? `${short} short` : `${-short} spare`}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </Section>
  )
}
