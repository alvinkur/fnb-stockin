import { useState } from 'react'
import Header from './components/Header'
import Landing from './components/Landing'
import Dashboard from './components/Dashboard'
import Forecast from './components/Forecast'
import Ingredients from './components/Ingredients'
import DataUpload from './components/DataUpload'
import Explore from './components/Explore'
import ModelComparison from './components/ModelComparison'
import Limitations from './components/Limitations'
import { useForecastData } from './lib/useForecastData'
import { meta } from './lib/data'

const SERVER_CMD = 'cd backend && uv run uvicorn main:app --reload --port 8000'

function Frame({ children }) {
  return <div className="flex min-h-screen flex-col bg-white">{children}</div>
}

function StatusBanner({ loading, error, reload }) {
  if (!loading && !error) return null
  return (
    <div className="border-b border-risk-warn/20 bg-risk-warn-bg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-xs sm:px-6">
        {loading && <span className="text-risk-warn">Recalculating forecasts on the ML server…</span>}
        {error && (
          <>
            <span className="text-risk-warn">
              ML server is not responding ({error}). Showing the last results.
            </span>
            <button type="button" onClick={reload} className="font-semibold text-cc-blue hover:underline">
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function Startup({ loading, error, reload, tab, setTab }) {
  return (
    <Frame>
      <Header tab={tab} setTab={setTab} />
      <main className="mx-auto flex min-h-[60vh] w-full max-w-3xl items-center px-4">
        {loading && !error && (
          <p className="mx-auto animate-pulse text-sm text-steel">Connecting to the ML server…</p>
        )}
        {error && (
          <div className="w-full rounded-3xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(35,31,32,0.04),0_12px_32px_rgba(35,31,32,0.06)]">
            <h1 className="font-display text-lg font-bold text-charcoal">ML server is not connected yet</h1>
            <p className="mt-2 text-sm leading-relaxed text-steel">
              The frontend needs the FastAPI backend to run the LightGBM model. Start it from the project folder:
            </p>
            <pre className="mt-3 overflow-x-auto rounded-xl border border-line bg-cloud p-3 text-xs text-charcoal">
              {SERVER_CMD}
            </pre>
            <p className="mt-2 text-xs text-risk-danger">Details: {error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-4 min-h-11 rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black"
            >
              Try again
            </button>
          </div>
        )}
      </main>
    </Frame>
  )
}

export default function App() {
  const [tab, setTab] = useState('beranda')
  const [store, setStore] = useState('all')
  const [safety, setSafety] = useState(meta.safety_default)
  const data = useForecastData(7)
  const common = { data, store, setStore, safety, setSafety, setTab }

  if (!data.fc) {
    return <Startup loading={data.loading} error={data.error} reload={data.reload} tab={tab} setTab={setTab} />
  }

  return (
    <Frame>
      <Header tab={tab} setTab={setTab} />
      <StatusBanner loading={data.loading} error={data.error} reload={data.reload} />
      <main className="flex-1">
        {tab === 'beranda' && <Landing {...common} />}
        {tab === 'dashboard' && <Dashboard {...common} />}
        {tab === 'prediksi' && <Forecast {...common} />}
        {tab === 'bahan' && <Ingredients {...common} />}
        {tab === 'data' && <DataUpload {...common} />}
        {tab === 'model' && (
          <>
            <Explore />
            <ModelComparison />
            <Limitations />
          </>
        )}
      </main>
      <footer className="border-t border-line bg-cloud py-7 text-center text-xs text-ink-400">
        © 2026 StockIn
      </footer>
    </Frame>
  )
}
