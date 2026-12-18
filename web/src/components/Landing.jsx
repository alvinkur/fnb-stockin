import { results, BEST, BASELINE, facts, pct, fmt } from '../lib/data'
import {
  addDays, hourlyTotals, actualHourly, ingredientNeed, defaultRecipe, ING_LABEL, INGREDIENTS,
  sum,
} from '../lib/forecast'

function Highlight({ children }) {
  return (
    <span className="relative inline-block whitespace-nowrap px-1.5">
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-[0.03em] top-[0.12em] -z-0 rounded-[0.5em] bg-gradient-to-r from-[#d7f9ec] via-[#c4f5e3] to-[#dcfaf0]"
      />
      <span className="relative bg-gradient-to-r from-[#0f766e] via-[#14b8a6] to-[#34d399] bg-clip-text text-transparent">
        {children}
      </span>
    </span>
  )
}

function getPreview(data, safety) {
  const fc = data?.fc
  const hist = data?.hist
  if (!fc) return null
  const tomorrow = addDays(fc.last, 1)
  const lastWeek = addDays(tomorrow, -7)
  const hourly = hourlyTotals(fc.rows, 'all', tomorrow)
  const act = actualHourly(hist, 'all', lastWeek)
  const total = sum(hourly, (r) => r.pred)
  const lwTotal = sum([...act.values()])
  const delta = lwTotal ? total / lwTotal - 1 : null
  const max = Math.max(1, ...hourly.map((r) => r.pred))
  const peak = hourly.reduce((a, r) => (r.pred > (a?.pred ?? -1) ? r : a), null)
  const busy = hourly.filter((r) => r.pred >= 0.85 * max).map((r) => `${String(r.hour).padStart(2, '0')}:00`)
  const { need } = ingredientNeed(fc.rows, defaultRecipe(), 'all', tomorrow)
  const top = INGREDIENTS.filter((i) => need[i] > 0)
    .sort((a, b) => need[b] - need[a])
    .slice(0, 3)
    .map((i) => ({
      name: ING_LABEL[i][0],
      qty: `${fmt(Math.ceil(need[i] * (1 + (safety ?? 0))))} ${ING_LABEL[i][1]}`,
    }))
  return {
    total,
    delta,
    peakRange: busy.length ? (busy.length > 1 ? `${busy[0]}–${busy[busy.length - 1]}` : busy[0]) : '–',
    peakVol: peak?.pred ?? 0,
    top,
    chart: hourly.map((r) => ({ hour: String(r.hour).padStart(2, '0'), v: Math.round(r.pred), peak: r.pred >= 0.85 * max })),
    maxV: max,
  }
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 10V3M5 5.5L8 2.5l3 3M3 11.5v1a1 1 0 001 1h8a1 1 0 001-1v-1" />
    </svg>
  )
}

function StepCard({ tilt = '', step, title, desc, children }) {
  return (
    <div
      className={`group flex min-w-0 flex-col rounded-[30px] border border-white bg-gradient-to-b from-white via-white to-[#f4f7f5] p-4 shadow-[0_18px_50px_rgba(15,23,42,0.09)] ring-1 ring-ink-100/80 transition duration-300 hover:-translate-y-1 hover:rotate-0 ${tilt}`}
    >
      <div className="relative h-52 overflow-hidden rounded-[22px] border border-ink-100/80 bg-gradient-to-b from-white to-[#f7faf9] p-5">
        {children}
      </div>
      <div className="px-4 pb-4 pt-7">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-300">{step}</div>
        <h3 className="mt-2 font-display text-xl font-bold leading-snug text-charcoal">{title}</h3>
        <p className="mt-2.5 text-[15px] leading-relaxed text-steel">{desc}</p>
      </div>
    </div>
  )
}

function FeatureCard({ title, desc, cta, tab, setTab, children }) {
  return (
    <div className="flex min-w-0 flex-col rounded-[30px] border border-line bg-gradient-to-b from-[#f8faf9] to-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_14px_36px_rgba(15,23,42,0.05)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_50px_rgba(15,23,42,0.08)]">
      <div className="relative h-52 overflow-hidden rounded-[22px] border border-ink-100/80 bg-white p-5">{children}</div>
      <div className="flex flex-1 flex-col px-4 pb-4 pt-7">
        <h3 className="font-display text-2xl font-bold tracking-tight text-charcoal">{title}</h3>
        <p className="mt-3 flex-1 text-[15px] leading-relaxed text-steel">{desc}</p>
        <button
          type="button"
          onClick={() => setTab?.(tab)}
          className="mt-6 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-cc-blue transition hover:text-cc-blue-700"
        >
          {cta} <ArrowIcon />
        </button>
      </div>
    </div>
  )
}

export default function Landing({ data, safety, setTab }) {
  const preview = getPreview(data, safety)

  const h = results.metrics.holdout_hourly
  const d = results.metrics.holdout_daily
  const find = (rows, m) => rows.find((r) => r.Model === m)
  const hBest = find(h, BEST).WAPE
  const hBase = find(h, BASELINE).WAPE
  const dBest = find(d, BEST).WAPE
  const dBase = find(d, BASELINE).WAPE
  const hGain = 1 - hBest / hBase
  const pctBest = Math.max(2, Math.round((hBest / hBase) * 100))

  return (
    <>
      {/* hero */}
      <section className="hero-bg relative flex min-h-[min(calc(100svh_-_5rem),840px)] items-center overflow-hidden px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto w-full max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-ink-200/70 bg-white/90 py-1 pl-1 pr-3.5 text-xs font-medium text-steel shadow-[0_4px_16px_rgba(15,23,42,0.05)] backdrop-blur">
            <span className="rounded-full bg-charcoal px-2.5 py-1 text-[11px] font-bold text-white">New</span>
            Hourly visit forecasts for coffee shops
            <span className="text-cc-blue">→</span>
          </div>

          <h1 className="mx-auto mt-8 max-w-5xl font-display text-[2.3rem] font-extrabold leading-[1.08] tracking-[-0.035em] text-charcoal sm:text-5xl lg:text-[3.75rem]">
            Predict every rush hour.
            <br className="hidden sm:block" /> Prevent every <Highlight>Stockout</Highlight>.
          </h1>

          <p className="mx-auto mt-7 max-w-2xl text-[15px] leading-relaxed text-steel sm:text-base">
            Turn coffee shop sales into hourly traffic forecasts and exact daily prep lists in one simple dashboard.
          </p>

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setTab?.('dashboard')}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(15,23,42,0.2)] transition hover:bg-black"
            >
              Open dashboard <ArrowIcon />
            </button>
            <button
              type="button"
              onClick={() => setTab?.('bahan')}
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-ink-200 bg-white px-6 py-3 text-sm font-semibold text-charcoal shadow-sm transition hover:border-ink-300 hover:bg-ink-50"
            >
              Ingredient plan
            </button>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-ink-400">
            <span>
              <b className="font-semibold text-ink-600">LightGBM (Poisson)</b>
            </span>
            <span>3 coffee shops</span>
            <span>7-day horizon</span>
            <span>Per store-hour</span>
          </div>
        </div>
      </section>

      {/* langkah */}
      <section className="relative px-4 pb-24 pt-4 sm:px-6 sm:pb-32 sm:pt-8">
        <div className="mx-auto grid max-w-5xl gap-7 md:grid-cols-3 md:gap-5 lg:gap-7">
          <StepCard
            step="Step 01"
            title="Get your data ready in minutes"
            desc="Drop in the register export — the browser immediately summarizes unique visits per store-hour."
            tilt="md:-rotate-[2.4deg] md:translate-y-3"
          >
            <div className="flex h-full flex-col">
              <div className="flex items-start justify-between">
                <div className="space-y-1.5 pt-1">
                  <div className="h-2 w-16 rounded-full bg-ink-100" />
                  <div className="h-2 w-10 rounded-full bg-ink-100/70" />
                </div>
                <span className="rounded-full bg-gradient-to-r from-[#0f766e] to-[#2dd4bf] px-3 py-1.5 text-[10px] font-bold text-white shadow-sm">
                  Upload CSV
                </span>
              </div>
              <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-white/80">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cc-blue-soft text-cc-blue">
                  <UploadIcon />
                </div>
                <div className="mt-2 h-2 w-24 rounded-full bg-ink-100" />
                <div className="mt-1.5 h-2 w-16 rounded-full bg-ink-100/70" />
              </div>
            </div>
          </StepCard>

          <StepCard
            step="Step 02"
            title="See tomorrow's rush hours"
            desc="LightGBM forecasts up to seven days ahead, per open hour and per store."
            tilt="md:rotate-[0.5deg]"
          >
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[10px] font-semibold text-steel">
                  Tomorrow&apos;s forecast
                </span>
                <span className="rounded-full bg-cc-blue-soft px-2.5 py-1 text-[10px] font-bold text-cc-blue">
                  {fmt(preview?.total ?? 0)} visits
                </span>
              </div>
              <div className="mt-4 flex flex-1 items-end gap-1.5">
                {(preview?.chart ?? []).map((d) => (
                  <div
                    key={d.hour}
                    className={`flex-1 rounded-t-md ${
                      d.peak ? 'bg-gradient-to-t from-[#0f766e] to-[#5eead4]' : 'bg-ink-100'
                    }`}
                    style={{ height: `${Math.max(12, (d.v / (preview?.maxV || 1)) * 100)}%` }}
                  />
                ))}
              </div>
            </div>
          </StepCard>

          <StepCard
            step="Step 03"
            title="Prep stock with confidence"
            desc="From recipe to grams, ml, and pcs — copy to WhatsApp or download as CSV."
            tilt="md:rotate-[2.4deg] md:translate-y-3"
          >
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between">
                <div className="h-2 w-16 rounded-full bg-ink-100" />
                <span className="rounded-full bg-mint px-2.5 py-1 text-[10px] font-bold text-cc-blue">
                  Ready before open
                </span>
              </div>
              <div className="mt-3.5 space-y-2">
                {(preview?.top ?? []).slice(0, 2).map((t, i) => (
                  <div
                    key={t.name}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 shadow-sm ${
                      i === 0 ? 'border-[#9ce8d4] bg-[#f1fcf8]' : 'border-ink-100/70 bg-white'
                    }`}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cc-blue-soft text-[10px] font-bold text-cc-blue">
                      {t.name.slice(0, 2)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-charcoal">{t.name}</div>
                      <div className="text-[10px] text-ink-400">to prep</div>
                    </div>
                    <div className="text-right text-xs font-bold text-charcoal">{t.qty}</div>
                  </div>
                ))}
              </div>
            </div>
          </StepCard>
        </div>
      </section>

      {/* logo */}
      <section className="border-y border-line/70 bg-gradient-to-b from-white via-[#fbfdfc] to-cloud/60 px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.4rem] bg-white shadow-[0_10px_25px_rgba(20,184,166,0.25)] ring-1 ring-line">
            <img src="/stockin-app-icon.svg" alt="StockIn" className="h-14 w-14" />
          </div>
          <h3 className="mt-4 font-display text-xl font-bold text-charcoal">Quick and easy setup</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-steel sm:text-base">
            “From register export to the prep list on the bar — one flow, no spreadsheets.”
          </p>
          <div className="mt-2 text-xs text-ink-400">
            How StockIn works · hourly forecasts, stock planning, model evaluation
          </div>
        </div>
        <div className="mx-auto mt-12 flex max-w-4xl flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-bold tracking-tight">
          <span className="border-b-2 border-charcoal pb-0.5 text-charcoal">LightGBM</span>
          <span className="text-ink-300">FastAPI</span>
          <span className="text-ink-300">Recharts</span>
          <span className="text-ink-300">Vite</span>
          <span className="text-ink-300">Tailwind CSS</span>
          <span className="text-ink-300">Maven Analytics</span>
        </div>
      </section>

      {/* fitur */}
      <section className="px-4 py-20 sm:px-6 sm:py-28">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-cc-blue">Features</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-charcoal sm:text-4xl">
              Everything that helps you run your café
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-steel sm:text-base">
              Forecasts, stock plans, and evaluation in one dashboard — just open a browser, no install needed at the
              register.
            </p>
          </div>

          <div className="mt-14 grid gap-7 md:grid-cols-2 sm:gap-8">
            <FeatureCard
              title="Daily operations summary"
              desc="Tomorrow's total visits, comparison with last week, busiest hours, and action tips."
              cta="Open dashboard"
              tab="dashboard"
              setTab={setTab}
            >
              <div className="flex h-full flex-col gap-2.5">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-line bg-cloud/70 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Forecast</div>
                    <div className="mt-1 font-display text-xl font-extrabold text-cc-blue">{fmt(preview?.total ?? 0)}</div>
                    <div className="text-[10px] text-steel">visits</div>
                  </div>
                  <div className="rounded-xl border border-line bg-cloud/70 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">Busiest</div>
                    <div className="mt-1 font-display text-xl font-extrabold text-charcoal">{preview?.peakRange ?? '–'}</div>
                    <div className="text-[10px] text-steel">≈{fmt(preview?.peakVol ?? 0)}/hr</div>
                  </div>
                  <div className="rounded-xl border border-line bg-cloud/70 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">vs last week</div>
                    <div
                      className={`mt-1 font-display text-xl font-extrabold ${
                        (preview?.delta ?? 0) >= 0 ? 'text-cc-green' : 'text-cc-coral-700'
                      }`}
                    >
                      {preview?.delta == null ? '–' : `${preview.delta >= 0 ? '+' : ''}${fmt(preview.delta * 100, 0)}%`}
                    </div>
                    <div className="text-[10px] text-steel">same day</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-[#9ce8d4] bg-[#f1fcf8] px-3 py-2.5">
                  <span className="h-2 w-2 rounded-full bg-cc-blue" />
                  <span className="text-xs font-medium text-cc-blue">Action tips &amp; confidence indicators ready to read</span>
                </div>
              </div>
            </FeatureCard>

            <FeatureCard
              title="Rush hour map"
              desc="Hourly forecasts for the next 1–7 days across all stores, ready to download as CSV."
              cta="View forecast"
              tab="prediksi"
              setTab={setTab}
            >
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between text-[10px] font-semibold text-ink-400">
                  <span>07:00</span>
                  <span className="rounded-full bg-cc-blue-soft px-2 py-0.5 text-cc-blue">7 days ahead</span>
                  <span>19:00</span>
                </div>
                <div className="grid flex-1 grid-cols-8 gap-1.5 py-3">
                  {Array.from({ length: 32 }, (_, i) => {
                    const v = ((i * 7) % 11 + ((i * 3) % 5)) / 15
                    return (
                      <div
                        key={i}
                        className="rounded-md"
                        style={{
                          background:
                            v > 0.55
                              ? `rgba(15,118,110,${0.25 + 0.65 * v})`
                              : `rgba(15,118,110,${0.06 + 0.22 * v})`,
                        }}
                      />
                    )
                  })}
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-steel">
                  <span>Quiet</span>
                  <span className="h-1.5 flex-1 rounded-full bg-gradient-to-r from-[#e8f3f1] to-[#0f766e]" />
                  <span>Busy</span>
                </div>
              </div>
            </FeatureCard>

            <FeatureCard
              title="Ingredient plan"
              desc="Ingredient needs by category with editable recipes and a stock buffer."
              cta="Open ingredients"
              tab="bahan"
              setTab={setTab}
            >
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">To prepare</span>
                  <span className="rounded-full bg-cc-blue-soft px-2 py-0.5 text-[10px] font-bold text-cc-blue">
                    buffer {Math.round((safety ?? 0) * 100)}%
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  {(preview?.top ?? []).map((t, i) => (
                    <div key={t.name} className="flex items-center gap-2.5 rounded-xl border border-ink-100/70 bg-cloud/50 px-3 py-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          ['bg-cc-blue', 'bg-cc-coral', 'bg-ink-300'][i] ?? 'bg-ink-300'
                        }`}
                      />
                      <span className="flex-1 text-xs font-semibold text-charcoal">{t.name}</span>
                      <span className="text-xs font-bold text-charcoal">{t.qty}</span>
                    </div>
                  ))}
                </div>
              </div>
            </FeatureCard>

            <FeatureCard
              title="Model evaluation"
              desc="WAPE comparison across models and baselines, demand patterns, and data limitations."
              cta="View evaluation"
              tab="model"
              setTab={setTab}
            >
              <div className="flex h-full flex-col justify-center gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-charcoal">LightGBM (Poisson)</span>
                    <span className="font-bold text-cc-blue">{pct(hBest, 1)}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0f766e] to-[#5eead4]"
                      style={{ width: `${pctBest}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-steel">Last-week baseline</span>
                    <span className="font-semibold text-steel">{pct(hBase, 1)}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink-100">
                    <div className="h-full w-full rounded-full bg-ink-300" />
                  </div>
                </div>
                <div className="text-[10px] text-ink-400">Hourly WAPE · 30-day test period</div>
              </div>
            </FeatureCard>
          </div>
        </div>
      </section>

      {/* validasi dan CTA */}
      <section className="px-4 pb-24 pt-4 sm:px-6 sm:pb-32 sm:pt-8">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-[36px] border border-line bg-gradient-to-b from-[#f2faf7] via-white to-white px-5 py-12 text-center sm:px-12 sm:py-16">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-cc-blue">Validation</span>
          <h2 className="mx-auto mt-3 max-w-2xl font-display text-2xl font-extrabold tracking-tight text-charcoal sm:text-3xl">
            Tested on 30 days the model had never seen
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-steel">
            Test period {results.meta.holdout[0]} – {results.meta.holdout[1]}. WAPE = total absolute error divided by
            total actual visits; lower is better.
          </p>

          <div className="mx-auto mt-10 grid max-w-4xl gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Hourly WAPE', value: pct(hBest), note: `Last-week baseline: ${pct(hBase)}`, accent: true },
              { label: 'Hourly improvement', value: pct(hGain, 0), note: 'vs raw last-week numbers' },
              { label: 'Daily WAPE', value: pct(dBest), note: `Baseline: ${pct(dBase)}` },
              { label: 'Unique visits', value: fmt(facts.visits), note: `from ${fmt(facts.rows)} transaction rows` },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-white/80 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{s.label}</div>
                <div
                  className={`mt-1.5 font-display text-2xl font-extrabold tracking-tight ${
                    s.accent ? 'text-cc-blue' : 'text-charcoal'
                  }`}
                >
                  {s.value}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-steel">{s.note}</div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setTab?.('dashboard')}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(15,23,42,0.2)] transition hover:bg-black"
            >
              Open dashboard <ArrowIcon />
            </button>
            <button
              type="button"
              onClick={() => setTab?.('data')}
              className="inline-flex min-h-12 items-center rounded-full border border-ink-200 bg-white px-6 py-3 text-sm font-semibold text-charcoal shadow-sm transition hover:border-ink-300 hover:bg-ink-50"
            >
              Upload new data
            </button>
          </div>

          <p className="mx-auto mt-5 max-w-2xl text-[11px] leading-relaxed text-ink-400">
            Data: Coffee Shop Sales (Maven Analytics), 3 coffee shops, Jan–Jun 2023. Recipes and stock rules are
            assumptions, so ingredient estimates are simulated.
          </p>
        </div>
      </section>
    </>
  )
}
