import {
  LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer,
} from 'recharts'
import { Section, Card } from './ui'
import { results, STORES, STORE_IDS, STORE_COLOR } from '../lib/data'
import { AX, TT, LG, GRID } from '../lib/theme'

export default function Explore() {
  const hourly = results.eda.hourly_avg
  const weekly = results.eda.weekly.slice(0, -1) // drop the partial last week

  return (
    <Section
      id="explore"
      title="Demand pattern"
      subtitle="Demand has a strong morning peak and differs by store, which is why hour and store are model inputs."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Average visits per hour, by store (open hours only)">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourly} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis {...AX} dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={12} />
                <YAxis {...AX} fontSize={12} />
                <Tooltip {...TT} labelFormatter={(h) => `${h}:00`} />
                <Legend {...LG} />
                {STORE_IDS.map((s) => (
                  <Line key={s} type="monotone" dataKey={s} name={STORES[s]} stroke={STORE_COLOR[s]} strokeWidth={2} dot={false} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Weekly visits by store (open hours only)">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weekly} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis {...AX} dataKey="week" tickFormatter={(d) => d.slice(5)} fontSize={12} />
                <YAxis {...AX} fontSize={12} />
                <Tooltip {...TT} labelFormatter={(d) => `Week ending ${d}`} />
                <Legend {...LG} />
                {STORE_IDS.map((s) => (
                  <Line key={s} type="monotone" dataKey={s} name={STORES[s]} stroke={STORE_COLOR[s]} strokeWidth={2} dot={false} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </Section>
  )
}
