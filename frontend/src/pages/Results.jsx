import { AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

const baseConc = Array.from({ length: 24 }).map((_, i) => Math.max(0, 35 * Math.exp(-0.12 * i)))
const data = baseConc.map((c, i) => ({
  t: i, conc: c, lo: Math.max(0, c * 0.8), hi: c * 1.2
}))

export default function Results() {
  let stored = null
  try { stored = JSON.parse(localStorage.getItem('vanco_result') || 'null') } catch {}
  return (
    <div className="card">
      <h2>Kết quả PK</h2>
      <ul>
        <li>Recommended Dose: {stored ? `${stored.perDose} mg q${stored.interval}h` : '—'}</li>
        <li>AUC24: {stored ? `${stored.auc} mg·h/L` : '—'}</li>
        <li>Clearance: {stored ? `${stored.cl.toFixed(2)} L/h` : '—'}</li>
        <li>Volume: {stored ? `${stored.v.toFixed(1)} L` : '—'}</li>
        <li>Half-life: {stored ? `${stored.t12.toFixed(1)} h` : '—'}</li>
      </ul>
      <p>Đồ thị nồng độ - thời gian và 95% CI minh hoạ.</p>
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="t" label={{ value: 'Giờ', position: 'insideBottomRight', offset: -4 }} />
          <YAxis label={{ value: 'mg/L', angle: -90, position: 'insideLeft' }} />
          <Tooltip />
          <Area type="monotone" dataKey="hi" stroke="#cbd5e1" fill="#e2e8f0" />
          <Area type="monotone" dataKey="lo" stroke="#cbd5e1" fill="#e2e8f0" />
          <Line type="monotone" dataKey="conc" stroke="#0ea5e9" strokeWidth={2} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="t" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey="conc" stroke="#22c55e" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
      <div className="grid two">
        <div className="card">
          <h3>SHAP plot</h3>
          <p>Placeholder cho giải thích AI (sẽ nhận dữ liệu từ API).</p>
        </div>
        <div className="card">
          <h3>Feature importance</h3>
          <p>Placeholder cho mức đóng góp của covariates.</p>
        </div>
      </div>
    </div>
  )
}
