import { Section, Card } from './ui'

const items = [
  'The data covers only 181 days (1 Jan–30 Jun 2023), so yearly seasonality cannot be learned or tested.',
  'It is a public training dataset (Maven Analytics), not a real café POS export, so results show a method, not a real café.',
  'There are no stock, recipe, or waste records. The ingredient planner uses assumed recipes and a simple stocking rule (forecast × buffer), so stockout and waste are simulated, not measured.',
  'There is no weather, holiday, or promotion data in the dataset.',
  'A visit is a unique (store, timestamp) pair. Two separate customers served in the same second would count as one.',
  'Opening hours are inferred (a slot is open if it has sales on at least half of the days). Early-morning slots active on only about half of the days cannot be classified as closed or quiet, so some zeros are treated as zero demand.',
  'Evaluation on this page covers the held-out test period (1–30 June 2023). The dashboard asks the FastAPI backend for new forecasts from uploaded data, but the model itself is not retrained there: run backend/train.py to retrain.',
  'All seven forecast days use real lags (7/14/21/28 days ago), so no chained predictions are involved. A horizon longer than seven days would need chained forecasts and is not offered.',
]

export default function Limitations() {
  return (
    <Section id="limits" title="Limitations" subtitle="What these results do and do not show.">
      <Card>
        <ul className="space-y-3 text-sm leading-relaxed text-ink-700">
          {items.map((t) => (
            <li key={t} className="flex gap-3">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cc-coral" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  )
}
