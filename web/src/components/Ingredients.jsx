import { useState } from 'react'
import { Section, Card, Field, Slider, inputCls } from './ui'
import { StoreSelect } from './Dashboard'
import {
  STORES, INGREDIENTS, CATEGORIES, ING_LABEL, defaultRecipe, ingredientNeed, fmt, fmtDate, downloadCsv,
} from '../lib/forecast'

export default function Ingredients({ data, store, setStore, safety, setSafety }) {
  const { fc } = data
  const dates = [...new Set(fc.rows.map((r) => r.date))].sort()
  const [date, setDate] = useState(dates[0])
  const [recipe, setRecipe] = useState(defaultRecipe)
  const day = dates.includes(date) ? date : dates[0]

  const { need, items } = ingredientNeed(fc.rows, recipe, store, day)
  const list = INGREDIENTS.filter((i) => need[i] > 0).map((i) => ({
    id: i,
    name: ING_LABEL[i][0],
    unit: ING_LABEL[i][1],
    need: need[i],
    stock: Math.ceil(need[i] * (1 + safety)),
  }))

  const metric = (v, unit) => {
    if (unit === 'g') return `${fmt(v / 1000, 1)} kg`
    if (unit === 'ml') return `${fmt(v / 1000, 1)} L`
    return null
  }

  const scope = store === 'all' ? 'All stores' : STORES[store]
  const text = [
    `Stock prep list, ${scope}, ${fmtDate(day, true)}`,
    ...list.map((r) => `- ${r.name}: ${fmt(r.stock)} ${r.unit}`),
    `(forecast + ${Math.round(safety * 100)}% buffer)`,
  ].join('\n')

  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this text:', text)
    }
  }

  const setCoef = (cat, i, v) => setRecipe((r) => ({ ...r, [cat]: { ...r[cat], [i]: v === '' ? '' : Number(v) } }))

  return (
    <Section
      id="bahan"
      title="Ingredient plan"
      subtitle="Visit forecasts are converted into ingredient needs through recipes. The recipes below are assumptions — adjust them to your own portions."
    >
      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Store">
            <StoreSelect store={store} setStore={setStore} />
          </Field>
          <Field label="Date">
            <select className={inputCls} value={day} onChange={(e) => setDate(e.target.value)}>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {fmtDate(d, true)}
                </option>
              ))}
            </select>
          </Field>
          <Slider label="Stock buffer" value={safety} onChange={setSafety} max={0.4} />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`To prepare: ${scope}, ${fmtDate(day)}`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="pb-3 font-semibold">Ingredient</th>
                <th className="pb-3 text-right font-semibold">Estimated use</th>
                <th className="pb-3 text-right font-semibold">Prepare</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="py-3 font-medium text-charcoal">{r.name}</td>
                  <td className="py-3 text-right text-steel">
                    <div>{fmt(r.need)} {r.unit}</div>
                    {metric(r.need, r.unit) && (
                      <div className="text-xs text-ink-400">≈ {metric(r.need, r.unit)}</div>
                    )}
                  </td>
                  <td className="py-3 text-right font-semibold text-cc-green">
                    <div>{fmt(r.stock)} {r.unit}</div>
                    {metric(r.stock, r.unit) && (
                      <div className="text-xs font-medium text-steel">≈ {metric(r.stock, r.unit)}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copy}
              className="min-h-11 rounded-full bg-cc-blue px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-cc-blue-700"
            >
              {copied ? 'Copied ✓' : 'Copy for WhatsApp'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(`stock_${day}.csv`, ['ingredient', 'unit', 'estimated_use', 'prepare'], list.map((r) => [r.name, r.unit, r.need.toFixed(1), r.stock]))
              }
              className="min-h-11 rounded-full border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 transition hover:border-ink-300 hover:bg-ink-50"
            >
              Download CSV
            </button>
          </div>
        </Card>

        <Card title="Estimated items sold by category">
          <table className="w-full text-sm">
            <tbody>
              {CATEGORIES.filter((c) => items[c] > 0.5).map((c) => (
                <tr key={c} className="border-t border-line first:border-0">
                  <td className="py-3 font-medium text-charcoal">{c}</td>
                  <td className="py-3 text-right text-steel">{fmt(items[c])} items</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="Recipe (ingredients per 1 item sold, editable)" className="mt-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="pb-3 font-semibold">Category</th>
                {INGREDIENTS.map((i) => (
                  <th key={i} className="pb-3 text-right font-semibold">
                    {ING_LABEL[i][0]} ({ING_LABEL[i][1]})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CATEGORIES.map((c) => (
                <tr key={c} className="border-t border-line">
                  <td className="py-2 font-medium text-charcoal">{c}</td>
                  {INGREDIENTS.map((i) => (
                    <td key={i} className="py-2 pl-2 text-right">
                      <input
                        type="number"
                        min="0"
                        value={recipe[c][i]}
                        onChange={(e) => setCoef(c, i, e.target.value)}
                        className={`${inputCls} w-24 text-right`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Section>
  )
}
