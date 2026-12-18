import { useState } from 'react'
import {
  ComposedChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer,
} from 'recharts'
import { Section, Card, Field, Slider, inputCls } from './ui'
import {
  STORES, STORE_IDS, DATES, MODELS, BEST, BASELINE, CATEGORIES, INGREDIENTS, ING_LABEL,
  MODEL_COLOR, label, fmt, defaultRecipe, ingredientRows, simulate, downloadCsv,
} from '../lib/data'
import { AX, TT, LG, GRID } from '../lib/theme'

const dayName = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export default function IngredientPlanner({ safety, setSafety }) {
  const [store, setStore] = useState('all')
  const [ing, setIng] = useState('susu_ml')
  const [model, setModel] = useState(BEST)
  const [date, setDate] = useState('2023-06-20')
  const [recipe, setRecipe] = useState(defaultRecipe)

  const rows = ingredientRows(recipe)
  const sim = simulate(rows, ing, store, safety)

  const getSeries = () => {
    const by = new Map()
    for (const r of rows) {
      if (r.ing !== ing || (store !== 'all' && r.store !== store)) continue
      const e = by.get(r.date) ?? { date: r.date, actual: 0, pred: 0 }
      e.actual += r.actual
      e.pred += r.pred[model]
      by.set(r.date, e)
    }
    return DATES.map((d) => {
      const e = by.get(d) ?? { actual: 0, pred: 0 }
      return { date: d, actual: e.actual, forecast: e.pred, stock: e.pred * (1 + safety) }
    })
  }
  const series = getSeries()

  const dayList = INGREDIENTS.map((i) => {
    const f = rows.filter((r) => r.ing === i && r.date === date && (store === 'all' || r.store === store))
    const need = f.reduce((a, r) => a + r.pred[model], 0)
    const actual = f.reduce((a, r) => a + r.actual, 0)
    return { ing: i, need, stock: need * (1 + safety), actual }
  }).filter((r) => r.need > 0 || r.actual > 0)

  const setCoef = (cat, i, v) =>
    setRecipe((r) => ({ ...r, [cat]: { ...r[cat], [i]: v === '' ? '' : Number(v) } }))

  const exportCsv = () =>
    downloadCsv(
      `prep_list_${store === 'all' ? 'all_stores' : STORES[store].replace(/\W+/g, '_')}_${date}.csv`,
      ['ingredient', 'forecast_need', 'recommended_stock', 'actual_used'],
      dayList.map((r) => [ING_LABEL[r.ing], r.need.toFixed(1), Math.ceil(r.stock), Math.round(r.actual)]),
    )

  return (
    <Section
      id="ingredients"
      title="Ingredient planner"
      subtitle="Visit forecasts are converted into items per category, then into ingredients using the recipe table below. The recipe values are assumptions (the dataset has no recipes or stock records), so treat the results as a simulation, not measured savings."
    >
      <Card>
        <div className="grid gap-4 md:grid-cols-5">
          <Field label="Store">
            <select className={inputCls} value={store} onChange={(e) => setStore(e.target.value)}>
              <option value="all">All stores</option>
              {STORE_IDS.map((s) => (
                <option key={s} value={s}>{STORES[s]}</option>
              ))}
            </select>
          </Field>
          <Field label="Ingredient">
            <select className={inputCls} value={ing} onChange={(e) => setIng(e.target.value)}>
              {INGREDIENTS.map((i) => (
                <option key={i} value={i}>{ING_LABEL[i]}</option>
              ))}
            </select>
          </Field>
          <Field label="Forecast model">
            <select className={inputCls} value={model} onChange={(e) => setModel(e.target.value)}>
              {MODELS.map((m) => (
                <option key={m} value={m}>{label(m)}</option>
              ))}
            </select>
          </Field>
          <Field label="Prep-list date">
            <select className={inputCls} value={date} onChange={(e) => setDate(e.target.value)}>
              {DATES.map((d) => (
                <option key={d} value={d}>{dayName(d)} 2023</option>
              ))}
            </select>
          </Field>
          <Slider label="Safety buffer" value={safety} onChange={setSafety} />
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title={`Daily need: ${ING_LABEL[ing]}`} className="lg:col-span-2">
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis {...AX} dataKey="date" tickFormatter={(d) => d.slice(5)} fontSize={12} />
                <YAxis {...AX} fontSize={12} tickFormatter={(v) => fmt(v)} />
                <Tooltip {...TT} labelFormatter={dayName} formatter={(v) => fmt(v)} />
                <Legend {...LG} />
                <Line type="monotone" dataKey="actual" name="Actual use" stroke={MODEL_COLOR.actual} strokeWidth={3} dot={false} />
                <Line type="monotone" dataKey="forecast" name={`Forecast (${label(model)})`} stroke={MODEL_COLOR[model]} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="stock" name="Recommended stock" stroke="#8a8a8a" strokeWidth={2} strokeDasharray="5 4" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Simulated outcome over the 30 days">
          <p className="mb-3 text-xs text-ink-400">
            Stock is prepared each store-day as forecast × (1 + buffer). Stockout = demand not covered; waste = stock left unused.
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-400">
                <th className="pb-2 font-medium">Model</th>
                <th className="pb-2 text-right font-medium">Stockout</th>
                <th className="pb-2 text-right font-medium">Waste</th>
              </tr>
            </thead>
            <tbody>
              {MODELS.map((m) => (
                <tr key={m} className={`border-t border-line ${m === model ? 'bg-cc-blue-soft' : ''}`}>
                  <td className="py-2">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLOR[m] }} />
                    {label(m)}
                  </td>
                  <td className="py-2 text-right">{fmt(sim[m].stockout, 1)}%</td>
                  <td className="py-2 text-right">{fmt(sim[m].waste, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-ink-400">
            Raise the buffer: stockout falls, waste rises. Compare {label(model)} with {label(BASELINE)} at the same buffer.
          </p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Prep list for ${dayName(date)}: ${label(model)} + ${Math.round(safety * 100)}% buffer`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-400">
                <th className="pb-2 font-medium">Ingredient</th>
                <th className="pb-2 text-right font-medium">Forecast</th>
                <th className="pb-2 text-right font-medium">Prepare</th>
                <th className="pb-2 text-right font-medium">Actually used</th>
              </tr>
            </thead>
            <tbody>
              {dayList.map((r) => (
                <tr key={r.ing} className="border-t border-line">
                  <td className="py-2">{ING_LABEL[r.ing]}</td>
                  <td className="py-2 text-right">{fmt(r.need)}</td>
                  <td className="py-2 text-right font-medium">{fmt(Math.ceil(r.stock))}</td>
                  <td className="py-2 text-right">{fmt(r.actual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" onClick={exportCsv} className="mt-4 rounded-full border border-ink-200 px-3 py-2 text-sm font-medium text-ink-700 hover:bg-cc-blue-soft">
            Download prep list as CSV
          </button>
        </Card>

        <Card title="Recipe assumptions: amount used per item sold (editable)">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-ink-400">
                  <th className="pb-2 pr-2 font-medium">Category</th>
                  {INGREDIENTS.map((i) => (
                    <th key={i} className="pb-2 pr-1 text-right font-medium">{ING_LABEL[i]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CATEGORIES.map((c) => (
                  <tr key={c} className="border-t border-line">
                    <td className="py-1 pr-2 text-ink-700">{c}</td>
                    {INGREDIENTS.map((i) => (
                      <td key={i} className="py-1 pr-1">
                        <input
                          type="number"
                          min="0"
                          value={recipe[c][i]}
                          onChange={(e) => setCoef(c, i, e.target.value)}
                          className="w-16 rounded border border-ink-200 bg-cloud px-1 py-0.5 text-right text-charcoal"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setRecipe(defaultRecipe())} className="mt-3 text-xs font-medium text-cc-blue hover:underline">
            Reset to default assumptions
          </button>
        </Card>
      </div>
    </Section>
  )
}
