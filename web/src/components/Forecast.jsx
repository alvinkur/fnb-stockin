import { useState } from 'react'
import { Section, Card } from './ui'
import { StoreSelect } from './Dashboard'
import { OPEN_HOURS, STORE_IDS, STORES, sel, fmt, fmtDate, downloadCsv } from '../lib/forecast'

export default function Forecast({ data, store, setStore }) {
  const { fc } = data
  const [days, setDays] = useState(7)

  const getGrid = () => {
    const rows = sel(fc.rows, store).filter((r) => r.ahead <= days)
    const dates = [...new Set(rows.map((r) => r.date))].sort()
    const hours = [...new Set((store === 'all' ? STORE_IDS : [store]).flatMap((s) => OPEN_HOURS[s]))].sort((a, b) => a - b)
    const cell = new Map()
    for (const r of rows) cell.set(`${r.date}|${r.hour}`, (cell.get(`${r.date}|${r.hour}`) ?? 0) + r.pred)
    return { dates, hours, cell, max: Math.max(1, ...cell.values()) }
  }
  const { dates, hours, cell, max } = getGrid()

  const exportCsv = () =>
    downloadCsv(
      `forecast_${store === 'all' ? 'all_stores' : STORES[store].replace(/\W+/g, '_')}.csv`,
      ['store', 'date', 'hour', 'predicted_visits', 'day_ahead'],
      fc.rows
        .filter((r) => r.ahead <= days && (store === 'all' || r.store === store))
        .map((r) => [STORES[r.store], r.date, r.hour, r.pred.toFixed(1), r.ahead]),
    )

  return (
    <Section
      id="prediksi"
      title="Hourly forecast"
      subtitle="Expected customer visits per hour. Darker color means busier."
    >
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <StoreSelect store={store} setStore={setStore} />
        <div className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-cloud p-1 text-sm">
          {[1, 3, 5, 7].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setDays(n)}
              className={`min-h-10 rounded-full px-4 py-1.5 font-medium transition ${
                days === n ? 'bg-white font-semibold text-cc-blue shadow-sm' : 'text-ink-600 hover:text-charcoal'
              }`}
            >
              {n} {n === 1 ? 'day' : 'days'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="min-h-11 rounded-full border border-ink-200 bg-white px-4 py-2 text-sm font-semibold text-ink-700 transition hover:border-ink-300 hover:bg-ink-50"
        >
          Download CSV
        </button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="text-xs text-ink-400">
                <th className="pb-3 text-left font-semibold uppercase tracking-wide">Hour</th>
                {dates.map((d) => (
                  <th key={d} className="px-1 pb-3 font-semibold">
                    {fmtDate(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h}>
                  <td className="pr-2 text-left text-xs font-medium text-steel">{String(h).padStart(2, '0')}:00</td>
                  {dates.map((d) => {
                    const v = cell.get(`${d}|${h}`)
                    const ratio = v === undefined ? 0 : v / max
                    return (
                      <td key={d} className="p-1">
                        <div
                          className="flex min-h-11 items-center justify-center rounded-lg px-2 font-medium"
                          style={{
                            background: v === undefined ? 'transparent' : `rgba(15,118,110,${0.08 + 0.78 * ratio})`,
                            color: ratio > 0.55 ? '#ffffff' : '#231f20',
                          }}
                        >
                          {v === undefined ? '' : fmt(v)}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-400">
          Every day uses real history (7/14/21/28-day lags and 4-week averages), so the seven days ahead are not
          chained predictions. Forecasts are computed by the ML server, not in the browser.
        </p>
      </Card>
    </Section>
  )
}
