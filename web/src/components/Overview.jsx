import { Section, Stat, Card } from './ui'
import { results, BEST, BASELINE, facts, label, pct, fmt } from '../lib/data'

const find = (rows, m) => rows.find((r) => r.Model === m)

function PeakBars() {
  const rows = results.eda.hourly_avg.map((r) => ({
    hour: r.hour,
    v: Object.entries(r).filter(([k]) => k !== 'hour').reduce((a, [, x]) => a + x, 0),
  }))
  const max = Math.max(...rows.map((r) => r.v))
  return (
    <div className="flex h-28 items-end gap-1.5">
      {rows.map((r) => {
        const peak = r.hour >= 7 && r.hour <= 10
        return (
          <div key={r.hour} className="flex flex-1 flex-col items-center gap-1">
            <div
              className={`w-full rounded-full ${peak ? 'bg-cc-blue' : 'bg-cc-blue-tint'}`}
              style={{ height: `${Math.max(8, (r.v / max) * 100)}%` }}
              title={`${r.hour}:00 — ${fmt(r.v, 1)} visits (3 stores)`}
            />
          </div>
        )
      })}
    </div>
  )
}

export default function Overview() {
  const h = results.metrics.holdout_hourly
  const d = results.metrics.holdout_daily
  const hBest = find(h, BEST).WAPE
  const hBase = find(h, BASELINE).WAPE
  const dBest = find(d, BEST).WAPE
  const dBase = find(d, BASELINE).WAPE
  const hGain = 1 - hBest / hBase
  const dGain = 1 - dBest / dBase

  return (
    <>
      <div id="overview" className="hero-bg relative overflow-hidden border-b border-line">
        <div className="mx-auto max-w-6xl px-4 pb-24 pt-20 text-center sm:px-6">
          <p className="text-sm font-semibold tracking-wide text-cc-blue">Business Data Analytics for Business</p>
          <h1 className="mx-auto mt-4 max-w-4xl font-display text-5xl font-bold leading-[1.05] tracking-tight text-charcoal md:text-7xl">
            Know the rush before it arrives
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-steel">
            Hourly customer-traffic forecasts for three coffee shops, turned into ingredient needs, so stock matches demand.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 text-sm">
            <a href="#forecast" className="inline-flex min-h-11 items-center rounded-full bg-cc-blue px-7 py-3 font-semibold text-white transition hover:bg-cc-blue-700">
              Open forecast explorer
            </a>
            <a href="#ingredients" className="inline-flex min-h-11 items-center rounded-full border border-ink-300 bg-white px-7 py-3 font-semibold text-charcoal transition hover:border-ink-400">
              Plan ingredients
            </a>
          </div>

          <div className="mx-auto mt-16 grid max-w-4xl items-end gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-line bg-white p-5 text-left shadow-[0_1px_2px_rgba(35,31,32,0.04),0_12px_32px_rgba(35,31,32,0.06)] md:-rotate-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-400">Hourly forecast error</div>
              <div className="mt-2 font-display text-4xl font-bold text-charcoal">{pct(hBest, 0)}</div>
              <div className="mt-1 text-xs text-steel">vs {pct(hBase, 0)} for the baseline</div>
              <div className="mt-3 inline-block rounded-full bg-cc-green-tint px-3 py-1 text-xs font-semibold text-cc-green">
                {pct(hGain, 0)} better
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-white p-5 text-left shadow-[0_1px_2px_rgba(35,31,32,0.04),0_12px_32px_rgba(35,31,32,0.06)] md:mb-6">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-400">Visits per hour, all stores</div>
              <div className="mt-3"><PeakBars /></div>
              <div className="mt-2 flex justify-between text-[10px] text-ink-400">
                <span>6:00</span><span className="font-semibold text-cc-blue">morning peak 7–10</span><span>20:00</span>
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-white p-5 text-left shadow-[0_1px_2px_rgba(35,31,32,0.04),0_12px_32px_rgba(35,31,32,0.06)] md:rotate-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-400">Unique visits analysed</div>
              <div className="mt-2 font-display text-4xl font-bold text-charcoal">{fmt(facts.visits)}</div>
              <div className="mt-1 text-xs text-steel">from {fmt(facts.rows)} transaction rows</div>
              <div className="mt-3 inline-block rounded-full bg-cc-blue-soft px-3 py-1 text-xs font-semibold text-cc-blue">
                3 stores · 181 days
              </div>
            </div>
          </div>
        </div>
      </div>

      <Section
        id="results"
        title="Headline results"
        subtitle={`Test period ${results.meta.holdout[0]} to ${results.meta.holdout[1]} (30 days, never used for tuning). Error metric: WAPE = total absolute error / total actual visits (lower is better).`}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={`Hourly WAPE, ${label(BEST)}`} value={pct(hBest)} note={`Baseline: ${pct(hBase)}`} />
          <Stat label="Hourly improvement vs baseline" value={pct(hGain, 0)} tone="good" note="vs. seasonal naive (same hour, 7 days ago)" />
          <Stat label={`Daily WAPE, ${label(BEST)}`} value={pct(dBest)} note={`Baseline: ${pct(dBase)}`} />
          <Stat
            label="Daily improvement vs baseline"
            value={pct(dGain, 0)}
            tone="warn"
            note="The advantage shrinks when hours are summed into days"
          />
        </div>
        <Card className="mt-4">
          <p className="text-sm leading-relaxed text-ink-700">
            The model is clearly better at forecasting individual hours, which is what prep decisions need. Once
            forecasts are summed to whole days, a simple same-weekday baseline is competitive, so daily and
            ingredient-level gains are modest. See the model comparison and ingredient planner for the full picture.
          </p>
        </Card>
      </Section>

      <Section
        id="data"
        title="The data, and two corrections to the raw counts"
        subtitle={`Coffee Shop Sales dataset (Maven Analytics via Kaggle): ${fmt(facts.rows)} transaction rows, 3 stores, 1 Jan–30 Jun 2023. This is a training dataset, not a live POS feed.`}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="1. Rows are not customers">
            <div className="flex items-end gap-6">
              <div>
                <div className="font-display text-3xl font-bold text-ink-300 line-through">{fmt(facts.rows)}</div>
                <div className="text-xs text-steel">transaction rows (line items)</div>
              </div>
              <div>
                <div className="font-display text-3xl font-bold text-cc-blue">{fmt(facts.visits)}</div>
                <div className="text-xs text-steel">unique visits (store + timestamp)</div>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-700">
              About 41% of rows share a timestamp with another row in the same store, so counting rows would overstate
              traffic by roughly 28%. The forecasting target is unique visits per store-hour.
            </p>
          </Card>
          <Card title="2. Closed hours are not zero demand">
            <div className="flex items-end gap-6">
              <div>
                <div className="font-display text-3xl font-bold text-ink-300">{fmt(facts.zero_slots_before_rule)}</div>
                <div className="text-xs text-steel">empty store-hour slots</div>
              </div>
              <div>
                <div className="font-display text-3xl font-bold text-cc-blue">{fmt(facts.zero_slots_in_open_hours)}</div>
                <div className="text-xs text-steel">empty slots inside opening hours</div>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-700">
              Most empty slots are hours the store is closed (for example Astoria never trades at 06:00 or 20:00). A
              slot counts as open if it has sales on at least half of the days, leaving {fmt(facts.open_slots)} of{' '}
              {fmt(facts.grid_slots)} slots for modelling.
            </p>
          </Card>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Stat label="Exact duplicate rows" value={fmt(facts.duplicates_no_id)} note="Kept: their IDs differ" />
          <Stat label="Missing transaction IDs" value={fmt(facts.missing_ids)} note="Not reconstructed" />
          <Stat label="Size 'Not Defined'" value={fmt(facts.size_not_defined)} note="Kept as its own category (mostly bakery and retail items)" />
        </div>
      </Section>
    </>
  )
}
