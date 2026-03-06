import { useState } from 'react'

function mockClearance(age, weight, scr, sex) {
  const sexF = sex === 'female' ? 0.85 : 1
  const wt = Math.max(30, Math.min(150, weight))
  const ag = Math.max(18, Math.min(90, age))
  const sc = Math.max(0.4, Math.min(8, scr))
  const crcl = ((140 - ag) * wt) / (72 * sc) * sexF
  const cl = Math.max(1, Math.min(9, crcl / 10))
  return cl
}
function mockDose(targetAuc, mic, cl) {
  const target = Math.max(200, Math.min(600, targetAuc))
  const m = Math.max(0.5, Math.min(2, mic))
  const aucNeed = target * m
  const daily = aucNeed * cl
  const interval = daily > 2500 ? 8 : daily > 1600 ? 12 : 24
  const perDose = Math.round(daily / (24 / interval) / 50) * 50
  return { perDose, interval, auc: Math.round((perDose * (24 / interval)) / cl) }
}

export default function Dosing() {
  const [form, setForm] = useState({
    age: '', sex: 'female', weight: '', height: '', scr: '', mic: 1, auc: 400,
    dose: '', doseTime: '', infusion: '',
    conc: '', sampleTime: ''
  })
  const [res, setRes] = useState(null)

  function onChange(e) {
    const { name, value } = e.target
    setForm(f => ({ ...f, [name]: value }))
  }
  function onSubmit(e) {
    e.preventDefault()
    const cl = mockClearance(+form.age, +form.weight, +form.scr, form.sex)
    const r = mockDose(+form.auc, +form.mic, cl)
    const v = Math.max(20, Math.min(80, (+form.weight || 70) * 0.6))
    const t12 = Math.max(4, Math.min(12, (0.693 * v) / cl))
    setRes({ ...r, cl: +cl.toFixed(2), v: +v.toFixed(1), t12: +t12.toFixed(1) })
    try { localStorage.setItem('vanco_result', JSON.stringify({ ...r, cl, v, t12 })) } catch {}
  }
  function onReset() {
    setForm({ age: '', sex: 'female', weight: '', height: '', scr: '', mic: 1, auc: 400, dose: '', doseTime: '', infusion: '', conc: '', sampleTime: '' })
    setRes(null)
  }

  return (
    <div className="grid two">
      <form className="card form" onSubmit={onSubmit}>
        <h2>Dose Calculator</h2>
        <h3>Patient covariates</h3>
        <label>Tuổi (năm)
          <input name="age" type="number" min="1" max="120" value={form.age} onChange={onChange} placeholder="ví dụ 65" required />
        </label>
        <label>Cân nặng (kg)
          <input name="weight" type="number" min="2" max="300" step="0.1" value={form.weight} onChange={onChange} placeholder="ví dụ 70" required />
        </label>
        <label>Chiều cao (cm)
          <input name="height" type="number" min="30" max="230" value={form.height} onChange={onChange} placeholder="ví dụ 168" />
        </label>
        <label>Giới tính
          <select name="sex" value={form.sex} onChange={onChange}>
            <option value="female">Nữ</option>
            <option value="male">Nam</option>
          </select>
        </label>
        <label>Creatinine huyết thanh (mg/dL)
          <input name="scr" type="number" min="0.2" max="15" step="0.01" value={form.scr} onChange={onChange} placeholder="ví dụ 1.0" required />
        </label>
        <h3>Dose history</h3>
        <label>Dose (mg)
          <input name="dose" type="number" value={form.dose} onChange={onChange} placeholder="ví dụ 1000" />
        </label>
        <label>Time (h)
          <input name="doseTime" type="number" value={form.doseTime} onChange={onChange} placeholder="ví dụ 0" />
        </label>
        <label>Infusion duration (h)
          <input name="infusion" type="number" step="0.1" value={form.infusion} onChange={onChange} placeholder="ví dụ 1" />
        </label>
        <h3>TDM input</h3>
        <label>MIC (mg/L)
          <input name="mic" type="number" min="0.25" max="4" step="0.01" value={form.mic} onChange={onChange} required />
        </label>
        <label>Mục tiêu AUC24 (mg·h/L)
          <input name="auc" type="number" min="200" max="700" step="1" value={form.auc} onChange={onChange} required />
        </label>
        <label>Concentration (mg/L)
          <input name="conc" type="number" step="0.1" value={form.conc} onChange={onChange} placeholder="ví dụ 20" />
        </label>
        <label>Sampling time (h)
          <input name="sampleTime" type="number" step="0.1" value={form.sampleTime} onChange={onChange} placeholder="ví dụ 12" />
        </label>
        <button className="btn primary" type="submit">Tạo phác đồ minh hoạ</button>
        <button className="btn" type="button" onClick={onReset}>Reset</button>
      </form>
      <div className="card">
        <h3>Kết quả</h3>
        {res ? (
          <ul>
            <li>Liều đề xuất: {res.perDose} mg</li>
            <li>Khoảng cách liều: q{res.interval}h</li>
            <li>AUC24 ước tính: {res.auc} mg·h/L</li>
            <li>Clearance: {res.cl} L/h</li>
            <li>Volume: {res.v} L</li>
            <li>Half-life: {res.t12} h</li>
          </ul>
        ) : <p>Chưa có dữ liệu.</p>}
      </div>
    </div>
  )
}
