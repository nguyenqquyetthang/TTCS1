import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area, LineChart, Line } from 'recharts'

const cards = [
  { label: 'Total Patients', value: 128 },
  { label: 'Active Treatments', value: 42 },
  { label: 'High Concentration Alerts', value: 7 },
  { label: 'Models Loaded', value: 3 }
]
const aucData = Array.from({ length: 20 }).map((_, i) => ({ bin: i * 25, count: Math.round(Math.max(1, 20 - Math.abs(10 - i))) }))
const patientsDaily = Array.from({ length: 14 }).map((_, i) => ({ day: `D${i+1}`, count: Math.round(10 + Math.random() * 15) }))
const tdmAlerts = Array.from({ length: 10 }).map((_, i) => ({ day: `D${i+1}`, alerts: Math.round(Math.random() * 6) }))

export default function Dashboard() {
  return (
    <div className="grid">
      <div className="grid two">
        {cards.map(c => (
          <div className="card" key={c.label}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <div style={{ color: '#475569', fontSize: 13 }}>{c.label}</div>
              <div className="badge" style={{ position: 'static', background: '#0ea5e9' }} />
            </div>
            <div style={{ fontSize: 28, fontWeight: 800 }}>{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid two">
        <div className="card">
          <h3>AUC distribution</h3>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={aucData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="bin" />
              <YAxis />
              <Tooltip />
              <Area type="monotone" dataKey="count" stroke="#0ea5e9" fill="#cfeffd" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h3>Số bệnh nhân theo ngày</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={patientsDaily}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="count" fill="#14b8a6" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <h3>Cảnh báo TDM</h3>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={tdmAlerts}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="day" />
            <YAxis />
            <Tooltip />
            <Line type="monotone" dataKey="alerts" stroke="#ef4444" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
