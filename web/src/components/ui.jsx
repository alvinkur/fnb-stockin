export function Section({ id, title, subtitle, children }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
      <h2 className="font-display text-3xl font-bold tracking-tight text-charcoal">{title}</h2>
      {subtitle && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-steel">{subtitle}</p>}
      <div className="mt-7">{children}</div>
    </section>
  )
}

export function Card({ title, children, className = '' }) {
  return (
    <div
      className={`min-w-0 rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(35,31,32,0.04),0_10px_28px_rgba(35,31,32,0.05)] sm:p-6 ${className}`}
    >
      {title && <h3 className="mb-4 font-display text-base font-semibold text-charcoal">{title}</h3>}
      {children}
    </div>
  )
}

export function Stat({ label, value, note, tone = 'default' }) {
  const tones = {
    default: 'text-charcoal',
    accent: 'text-cc-blue',
    good: 'text-cc-green',
    warn: 'text-risk-warn',
    danger: 'text-risk-danger',
  }
  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(35,31,32,0.04),0_10px_28px_rgba(35,31,32,0.05)]">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-400">{label}</div>
      <div className={`mt-2 font-display text-3xl font-bold tracking-tight ${tones[tone] ?? tones.default}`}>
        {value}
      </div>
      {note && <div className="mt-1.5 text-xs text-steel">{note}</div>}
    </div>
  )
}

export function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-semibold text-ink-700">{label}</span>
      {children}
    </label>
  )
}

export const inputCls =
  'min-h-11 rounded-xl border border-ink-200 bg-white px-3.5 py-2 text-sm text-charcoal shadow-sm transition placeholder:text-ink-400 focus:border-cc-blue focus:outline-none focus:ring-2 focus:ring-cc-blue/20'

export function Slider({ label, value, onChange, min = 0, max = 0.3, step = 0.01 }) {
  return (
    <Field label={`${label}: ${Math.round(value * 100)}%`}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 accent-cc-blue"
      />
    </Field>
  )
}

export function ModelChecks({ models, selected, onToggle, colors, labelFn }) {
  return (
    <div className="flex flex-wrap gap-2">
      {models.map((m) => {
        const on = selected.includes(m)
        return (
          <button
            key={m}
            type="button"
            onClick={() => onToggle(m)}
            className={`flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              on
                ? 'border-cc-blue bg-cc-blue-soft text-charcoal shadow-sm'
                : 'border-ink-200 bg-white text-ink-400 hover:border-ink-300 hover:text-ink-700'
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? colors[m] : '#c4c4c4' }} />
            {labelFn(m)}
          </button>
        )
      })}
    </div>
  )
}
