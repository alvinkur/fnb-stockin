import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer,
} from 'recharts'
import { Section, Card } from './ui'
import { results, MODELS, BEST, STORES, STORE_IDS, STORE_COLOR, MODEL_COLOR, label, fmt } from '../lib/data'
import { AX, TT, LG, GRID } from '../lib/theme'

function MetricTable({ title, rows }) {
  const best = Math.min(...rows.map((r) => r.WAPE))
  return (
    <Card title={title}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-ink-400">
            <th className="pb-3 font-semibold">Model</th>
            <th className="pb-3 text-right font-semibold">MAE</th>
            <th className="pb-3 text-right font-semibold">RMSE</th>
            <th className="pb-3 text-right font-semibold">WAPE</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.Model} className="border-t border-line">
              <td className="py-3 font-medium text-charcoal">
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLOR[r.Model] }} />
                {label(r.Model)}
              </td>
              <td className="py-3 text-right text-steel">{fmt(r.MAE, 2)}</td>
              <td className="py-3 text-right text-steel">{fmt(r.RMSE, 2)}</td>
              <td className={`py-3 text-right ${r.WAPE === best ? 'font-semibold text-cc-green' : 'text-steel'}`}>
                {fmt(r.WAPE * 100, 1)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

const LABEL_NAME = { sepi: 'Quiet', normal: 'Normal', ramai: 'Busy' }

function LabelTable() {
  const scores = Object.entries(results.metrics.labels).sort((a, b) => b[1].macro_F1 - a[1].macro_F1)
  const bestF1 = scores[0][1].macro_F1
  const { labels, matrix } = results.metrics.label_confusion
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card title="Busy / quiet hour labels (store-week ranking)">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-ink-400">
              <th className="pb-3 font-semibold">Model</th>
              <th className="pb-3 text-right font-semibold">Accuracy</th>
              <th className="pb-3 text-right font-semibold">Macro F1</th>
            </tr>
          </thead>
          <tbody>
            {scores.map(([m, v]) => (
              <tr key={m} className="border-t border-line">
                <td className="py-3 font-medium text-charcoal">
                  <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLOR[m] }} />
                  {label(m)}
                </td>
                <td className="py-3 text-right text-steel">{fmt(v.accuracy * 100, 1)}%</td>
                <td className={`py-3 text-right ${v.macro_F1 === bestF1 ? 'font-semibold text-cc-green' : 'text-steel'}`}>
                  {fmt(v.macro_F1, 3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs leading-relaxed text-ink-400">
          Each store-hour is ranked within its store and week: bottom 25% = quiet, top 25% = busy.
        </p>
      </Card>
      <Card title={`${label(BEST)}: predicted vs actual label (June)`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-ink-400">
              <th className="pb-3 font-semibold">Actual / Predicted</th>
              {labels.map((l) => (
                <th key={l} className="pb-3 text-right font-semibold">{LABEL_NAME[l]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((a, i) => (
              <tr key={a} className="border-t border-line">
                <td className="py-3 font-medium text-charcoal">{LABEL_NAME[a]}</td>
                {matrix[i].map((n, j) => (
                  <td key={j} className={`py-3 text-right ${i === j ? 'font-semibold text-charcoal' : 'text-steel'}`}>
                    {fmt(n)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

function JulyForecast() {
  const j = results.forecast_july
  const days = [...new Set(j.rows.map((r) => r[1]))].sort()
  const data = days.map((d) => {
    const row = { day: new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }) }
    for (const s of STORE_IDS) {
      row[s] = Math.round(j.rows.filter((r) => r[0] === s && r[1] === d).reduce((a, r) => a + r[3], 0))
    }
    return row
  })
  return (
    <Card title="Forecast visits per day, 1-7 July 2023 (LightGBM, trained on all data to 30 June)">
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            <XAxis {...AX} dataKey="day" fontSize={12} />
            <YAxis {...AX} fontSize={12} />
            <Tooltip {...TT} />
            <Legend {...LG} />
            {STORE_IDS.map((s) => (
              <Bar key={s} dataKey={s} name={STORES[s]} fill={STORE_COLOR[s]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

export default function ModelComparison() {
  const byStore = STORE_IDS.map((s) => ({
    store: STORES[s],
    ...Object.fromEntries(MODELS.map((m) => [m, results.metrics.by_store[s][m]])),
  }))
  const imp = Object.entries(results.metrics.importance)
  const total = imp.reduce((a, [, v]) => a + v, 0)
  const impData = imp
    .map(([k, v]) => ({ feature: k, share: (100 * v) / total }))
    .sort((a, b) => b.share - a.share)

  return (
    <Section
      id="models"
      title="Model comparison"
      subtitle="Baselines (seasonal naive, historical mean, 4-week mean), Prophet and machine-learning models (LightGBM, LightGBM + holidays, Random Forest), reproduced from forecasting.ipynb and evaluated on the 30-day June test period. MAE and RMSE are in visits per store-hour (or per store-day for the daily table)."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <MetricTable title="Hourly forecast (store-hour level)" rows={results.metrics.holdout_hourly} />
        <MetricTable title="Daily totals (hours summed per store-day)" rows={results.metrics.holdout_daily} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Hourly WAPE by store (lower is better)">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byStore} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis {...AX} dataKey="store" fontSize={12} />
                <YAxis {...AX} tickFormatter={(v) => `${Math.round(v * 100)}%`} fontSize={12} />
                <Tooltip {...TT} formatter={(v) => `${fmt(v * 100, 1)}%`} />
                <Legend {...LG} formatter={label} />
                {MODELS.map((m) => (
                  <Bar key={m} dataKey={m} name={m} fill={MODEL_COLOR[m]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title={`What drives the ${label(BEST)} forecast (share of total gain)`}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={impData} layout="vertical" margin={{ top: 8, right: 24, left: 16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis {...AX} type="number" tickFormatter={(v) => `${Math.round(v)}%`} fontSize={12} />
                <YAxis {...AX} type="category" dataKey="feature" width={80} fontSize={12} />
                <Tooltip {...TT} formatter={(v) => `${fmt(v, 1)}%`} />
                <Bar dataKey="share" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {impData.map((d) => (
                    <Cell key={d.feature} fill={d.feature === 'lag_7d_ratio' ? '#0f766e' : '#b7e4dc'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-400">
            lag_7d_ratio = same hour last week divided by the store level; 14/21/28-day lags and mean_4w_ratio work
            the same way.
          </p>
        </Card>
      </div>

      <LabelTable />
      <div className="mt-4">
        <JulyForecast />
      </div>
    </Section>
  )
}
