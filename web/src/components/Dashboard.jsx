import { useState } from 'react'
import {
  ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Cell, Legend,
} from 'recharts'
import { Section, Card, Stat, inputCls } from './ui'
import { AX, TT, LG, GRID } from '../lib/theme'
import { results } from '../lib/data'
import {
  STORES, STORE_IDS, TRAINED_UNTIL, addDays, dailyTotals, hourlyTotals, actualHourly, ingredientNeed,
  defaultRecipe, ING_LABEL, INGREDIENTS, fmt, fmtDate, pct, sum,
} from '../lib/forecast'

const hh = (h) => `${String(h).padStart(2, '0')}:00`

export function StoreSelect({ store, setStore }) {
  return (
    <select className={inputCls} value={store} onChange={(e) => setStore(e.target.value)}>
      <option value="all">All stores</option>
      {STORE_IDS.map((s) => (
        <option key={s} value={s}>
          {STORES[s]}
        </option>
      ))}
    </select>
  )
}

export default function Dashboard({ data, store, setStore, safety, setTab }) {
  const { fc, hist, bt, uploads } = data
  const [pick, setPick] = useState(0)
  const daily = dailyTotals(fc.rows, store)
  const idx = Math.min(pick, Math.max(daily.length - 1, 0))
  const tomorrow = daily[idx]?.date ?? addDays(fc.last, 1)
  const isFirst = idx === 0
  const lastWeek = addDays(tomorrow, -7)

  const getHourly = () => {
    const act = actualHourly(hist, store, lastWeek)
    return hourlyTotals(fc.rows, store, tomorrow).map((r) => ({
      hour: hh(r.hour),
      forecast: Math.round(r.pred),
      lastweek: act.get(r.hour),
    }))
  }
  const hourly = getHourly()

  const tmr = daily[idx]?.total ?? 0
  const lwTotal = sum(hourly, (r) => r.lastweek ?? 0)
  const delta = lwTotal ? tmr / lwTotal - 1 : null
  const peak = hourly.reduce((a, r) => (r.forecast > (a?.forecast ?? -1) ? r : a), null)
  const weekTotal = sum(daily, (d) => d.total)

  const getTips = () => {
    if (!hourly.length) return []
    const max = Math.max(...hourly.map((r) => r.forecast))
    const busy = hourly.filter((r) => r.forecast >= 0.85 * max).map((r) => r.hour)
    const out = [
      `Busiest hours on ${fmtDate(tomorrow, true)}: ${busy[0]}${busy.length > 1 ? `–${busy[busy.length - 1]}` : ''}. Schedule full staff and have ingredients on the counter before then.`,
    ]
    if (daily.length > 1) {
      const best = daily.reduce((a, d) => (d.total > a.total ? d : a))
      const worst = daily.reduce((a, d) => (d.total < a.total ? d : a))
      out.push(`Busiest day this week: ${fmtDate(best.date, true)} (≈${fmt(best.total)} visits). Quietest: ${fmtDate(worst.date, true)} (≈${fmt(worst.total)}).`)
    }
    const { need } = ingredientNeed(fc.rows, defaultRecipe(), store, tomorrow)
    const top = INGREDIENTS.filter((i) => need[i] > 0)
      .sort((a, b) => need[b] - need[a])
      .slice(0, 3)
      .map((i) => `${ING_LABEL[i][0]} ${fmt(Math.ceil(need[i] * (1 + safety)))} ${ING_LABEL[i][1]}`)
    if (top.length) out.push(`Suggested stock for ${isFirst ? 'tomorrow' : fmtDate(tomorrow, true)} (including ${Math.round(safety * 100)}% buffer): ${top.join(', ')}.`)
    return out
  }
  const tips = getTips()

  const hold = results.metrics.holdout_hourly.find((r) => r.Model === results.meta.best_ml)
  const holdBase = results.metrics.holdout_hourly.find((r) => r.Model === results.meta.baseline)

  return (
    <Section
      id="dashboard"
      title="Forecast summary"
      subtitle={`Latest data: ${fmtDate(fc.last, true)}. Pick any of the next ${daily.length} days below.`}
    >
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <StoreSelect store={store} setStore={setStore} />
        {!uploads.length && (
          <button
            type="button"
            onClick={() => setTab('data')}
            className="min-h-11 rounded-xl border border-risk-warn/25 bg-risk-warn-bg px-4 py-2 text-left text-sm text-risk-warn transition hover:border-risk-warn/40"
          >
            Using sample data through {fmtDate(TRAINED_UNTIL)}. Upload recent data so forecasts follow your store&apos;s conditions →
          </button>
        )}
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPick(Math.max(0, idx - 1))}
          disabled={idx === 0}
          aria-label="Previous day"
          className="min-h-11 rounded-xl border border-ink-200 px-3 text-sm disabled:opacity-40"
        >
          ←
        </button>
        {daily.map((d, i) => (
          <button
            key={d.date}
            type="button"
            onClick={() => setPick(i)}
            aria-pressed={i === idx}
            className={`min-h-11 rounded-xl border px-3 text-sm transition ${
              i === idx ? 'border-transparent bg-[#0f766e] font-semibold text-white' : 'border-ink-200 text-ink-700 hover:border-ink-400'
            }`}
          >
            {fmtDate(d.date)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPick(Math.min(daily.length - 1, idx + 1))}
          disabled={idx >= daily.length - 1}
          aria-label="Next day"
          className="min-h-11 rounded-xl border border-ink-200 px-3 text-sm disabled:opacity-40"
        >
          →
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Forecast ${fmtDate(tomorrow)}`} value={fmt(tmr)} note="customer visits" tone="accent" />
        <Stat
          label="Compared with last week"
          value={delta === null ? '–' : `${delta >= 0 ? '+' : ''}${fmt(delta * 100, 0)}%`}
          note={`same day, ${fmtDate(lastWeek)}`}
          tone={delta !== null && delta < -0.1 ? 'warn' : 'good'}
        />
        <Stat label="Busiest hour" value={peak?.hour ?? '–'} note={peak ? `≈${fmt(peak.forecast)} visits` : ''} />
        <Stat label="7-day total" value={fmt(weekTotal)} note="predicted visits" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title={`Hourly: ${fmtDate(tomorrow, true)}`}>
          <div className="h-72">
            <ResponsiveContainer>
              <ComposedChart data={hourly}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="hour" {...AX} />
                <YAxis {...AX} />
                <Tooltip {...TT} />
                <Legend {...LG} />
                <Bar dataKey="forecast" name="Forecast" fill="#0f766e" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                <Line dataKey="lastweek" name="Last week (actual)" stroke="#fa7267" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Next 7 days">
          <div className="h-72">
            <ResponsiveContainer>
              <ComposedChart data={daily.map((d) => ({ ...d, label: fmtDate(d.date), total: Math.round(d.total) }))}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" {...AX} />
                <YAxis {...AX} />
                <Tooltip {...TT} />
                <Bar dataKey="total" name="Visits" cursor="pointer" onClick={(_, i) => setPick(i)} radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {daily.map((d) => (
                    <Cell key={d.date} fill="#0f766e" fillOpacity={d.date === tomorrow ? 1 : 0.4} />
                  ))}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-400">
            Every day uses real history (7/14/21/28-day lags), so there are no chained predictions. The solid bar is the
            selected day; click a bar to switch.
          </p>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title={isFirst ? 'Tips for tomorrow' : `Tips for ${fmtDate(tomorrow, true)}`}>
          <ol className="space-y-3">
            {tips.map((t, i) => (
              <li key={t} className="flex gap-3 text-sm leading-relaxed text-ink-700">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cc-blue-soft text-xs font-bold text-cc-blue">
                  {i + 1}
                </span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="How reliable is this?">
          {bt ? (
            <div className="space-y-2 text-sm text-ink-700">
              <p>
                Tested on <b className="font-semibold text-charcoal">{bt.days.length} days of your new data</b> (one-day-ahead forecast vs. actual):
              </p>
              <p className="font-display text-3xl font-bold text-cc-green">Off by ±{pct(bt.wape, 0)}</p>
              <p className="text-steel">
                Benchmark (using last week&apos;s numbers as-is): ±{bt.naiveWape === null ? '–' : pct(bt.naiveWape, 0)}.
              </p>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-ink-700">
              <p>
                On the holdout test {fmtDate(results.meta.holdout[0], true)} –{' '}
                {fmtDate(results.meta.holdout[1], true)}, hourly forecasts were off by an average of:
              </p>
              <p className="font-display text-3xl font-bold text-cc-green">±{pct(hold.WAPE, 0)}</p>
              <p className="text-steel">
                A naive approach (last week&apos;s numbers) was off by ±{pct(holdBase.WAPE, 0)}. Upload new data to see
                accuracy on your store.
              </p>
            </div>
          )}
        </Card>
      </div>
    </Section>
  )
}
