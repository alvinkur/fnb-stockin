export const TABS = [
  ['beranda', 'Home'],
  ['dashboard', 'Dashboard'],
  ['prediksi', 'Forecast'],
  ['bahan', 'Ingredients'],
  ['data', 'New data'],
  ['model', 'Model evaluation'],
]

export default function Header({ tab, setTab }) {
  return (
    <header className="sticky top-0 z-30 bg-white/80 px-3 pt-3 backdrop-blur-xl sm:px-5 sm:pt-4">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-ink-100 bg-white/85 py-1.5 pl-5 pr-1.5 shadow-[0_10px_35px_rgba(15,23,42,0.07)] backdrop-blur-xl">
        <button
          type="button"
          onClick={() => setTab('beranda')}
          className="flex min-h-10 items-center gap-2 font-display text-lg font-extrabold tracking-tight text-charcoal"
        >
          <img src="/stockin-icon.svg" alt="" className="h-8 w-8" />
          <span>Stock<span className="text-cc-blue">In</span></span>
        </button>
        <nav className="hidden items-center gap-0.5 text-sm md:flex">
          {TABS.map(([id, text]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-10 rounded-full px-3.5 py-2 font-medium transition ${
                tab === id
                  ? 'bg-ink-50 font-semibold text-charcoal'
                  : 'text-ink-400 hover:bg-ink-50 hover:text-charcoal'
              }`}
            >
              {text}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setTab('data')}
          className="hidden min-h-10 items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black sm:inline-flex"
        >
          Upload data
        </button>
      </div>
      <nav className="mx-auto mt-2 flex max-w-6xl gap-1 overflow-x-auto rounded-full border border-ink-100 bg-white/90 p-1.5 text-sm shadow-[0_10px_30px_rgba(15,23,42,0.06)] backdrop-blur-xl md:hidden">
        {TABS.map(([id, text]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-10 whitespace-nowrap rounded-full px-3.5 py-2 font-medium transition ${
              tab === id ? 'bg-ink-50 font-semibold text-charcoal' : 'text-ink-400'
            }`}
          >
            {text}
          </button>
        ))}
      </nav>
    </header>
  )
}
