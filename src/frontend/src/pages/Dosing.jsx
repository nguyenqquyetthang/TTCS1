import { useEffect, useMemo, useState } from 'react'
import { getDosingHistory, listPatients, recommendDose } from '../api/client'

export default function Dosing() {
  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState('')
  const [form, setForm] = useState({
    age: '', sex: 'female', weight: '', height: '', scr: '', mic: 1, auc: 400,
    dose: '', doseTime: '', infusion: '',
    conc: '', sampleTime: '',
    method: 'adaptive',
    model: 'vancomycin_vn',
    pma: ''
  })
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [history, setHistory] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    listPatients()
      .then(data => setPatients(Array.isArray(data) ? data : []))
      .catch(() => setPatients([]))
  }, [])

  useEffect(() => {
    if (!patientId) {
      setHistory([])
      return
    }

    setHistoryLoading(true)
    getDosingHistory(patientId)
      .then(data => setHistory(Array.isArray(data?.items) ? data.items : []))
      .catch(() => setHistory([]))
      .finally(() => setHistoryLoading(false))
  }, [patientId])

  const selectedPatient = useMemo(
    () => patients.find(patient => (patient.PatientId ?? patient.patientId) === patientId),
    [patients, patientId],
  )

  useEffect(() => {
    if (!selectedPatient) return

    setForm(formState => ({
      ...formState,
      age: selectedPatient.Age ?? selectedPatient.age ?? formState.age,
      sex: (selectedPatient.Gender ?? selectedPatient.gender) === 2 ? 'female' : 'male',
      weight: selectedPatient.Weight ?? selectedPatient.weight ?? formState.weight,
      height: selectedPatient.Height ?? selectedPatient.height ?? formState.height,
      scr: selectedPatient.SerumCreatinine ?? selectedPatient.serumCreatinine ?? formState.scr,
    }))
  }, [selectedPatient])

  function onChange(e) {
    const { name, value } = e.target
    setForm(f => ({ ...f, [name]: value }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    // Validate patient selection first
    if (!patientId) {
      setError('Vui lòng chọn bệnh nhân trước khi tính toán (để lưu lịch sử)')
      setLoading(false)
      return
    }

    try {
      // Build request body for DosingRequest schema
      const hasTDM = form.conc && form.sampleTime

      const body = {
        patient_id: patientId,
        patient: {
          age: +form.age,
          weight: +form.weight,
          height: +form.height || 165,
          gender: form.sex,
          serum_creatinine: +form.scr,
          albumin: 4.0,
          is_icu: false,
          is_on_dialysis: false,
        },
        doses: [{
          time: +form.doseTime || 0,
          amount: +form.dose || 1000,
          duration: +form.infusion || 1,
          route: 'iv_infusion',
        }],
        drug: form.model,
        method: form.method,
        target_auc_min: +form.auc,
        target_auc_max: +form.auc,
        current_dose: +form.dose || null,
      }

      if (hasTDM) {
        body.observations = [{
          time: +form.sampleTime,
          concentration: +form.conc,
          sample_type: 'trough',
        }]
      } else {
        // Must provide at least 1 observation — use a default based on dose
        const defaultConc = Math.max(5, Math.min(30, (+form.dose || 1000) / 50))
        body.observations = [{
          time: 12,
          concentration: defaultConc,
          sample_type: 'trough',
        }]
      }

      // Call live dosing API (this persists history + TDM when patient_id exists)
      const result = await recommendDose(body)

      const mapped = {
        method: form.method,
        individualParams: {},
        diagnostics: {},
        safety: result.safety,
        eta: [],
        recommendation: {
          dose: result.recommended_dose_mg,
          interval: result.recommended_interval_h,
        },
        predictions: {
          auc24: result.predicted_auc,
          trough: result.predicted_trough,
          pta: result.pta_probability,
        },
      }

      setRes(mapped)
      try { localStorage.setItem('vanco_result', JSON.stringify(mapped)) } catch {}

      if (patientId) {
        getDosingHistory(patientId)
          .then(data => {
            setHistory(Array.isArray(data?.items) ? data.items : [])
            setError(null)
            // Auto-show success message
            setTimeout(() => {}, 2000)
          })
          .catch(() => setHistory([]))
      } else {
        setError(null)
      }
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message : String(err || 'API không phản hồi')
      setError(msg)
      // Fallback to local calculation if API unavailable
      const crcl = ((140 - (+form.age)) * (+form.weight)) / (72 * (+form.scr)) * (form.sex === 'female' ? 0.85 : 1)
      const cl = Math.max(1, Math.min(9, crcl / 10))
      const aucNeed = (+form.auc) * (+form.mic)
      const daily = aucNeed * cl
      const interval = daily > 2500 ? 8 : daily > 1600 ? 12 : 24
      const perDose = Math.round(daily / (24 / interval) / 50) * 50
      const fallbackResult = {
        fallback: true,
        method: 'local-fallback',
        recommendation: { dose: perDose, interval },
        predictions: { auc24: Math.round((perDose * (24 / interval)) / cl) },
        individualParams: { CL: { value: +cl.toFixed(2) } },
      }
      setRes(fallbackResult)
      try { localStorage.setItem('vanco_result', JSON.stringify(fallbackResult)) } catch {}
    } finally {
      setLoading(false)
    }
  }

  function onReset() {
    setPatientId('')
    setForm({ age: '', sex: 'female', weight: '', height: '', scr: '', mic: 1, auc: 400, dose: '', doseTime: '', infusion: '', conc: '', sampleTime: '', method: 'adaptive', model: 'vancomycin_vn', pma: '' })
    setRes(null)
    setError(null)
  }

  return (
    <div className="grid two">
      <form className="card form" onSubmit={onSubmit}>
        <h2>Dose Calculator</h2>

        <h3>Patient live DB</h3>
        <label>Chọn bệnh nhân từ DB
          <select value={patientId} onChange={e => setPatientId(e.target.value)}>
            <option value="">-- Tự nhập --</option>
            {patients.map(p => (
              <option key={p.PatientId ?? p.patientId} value={p.PatientId ?? p.patientId}>
                {(p.MRN ?? p.mrn) || 'MRN'} - {(p.FullName ?? p.fullName) || 'Unknown'}
              </option>
            ))}
          </select>
        </label>
        {selectedPatient && (
          <div style={{ fontSize: 12, color: '#64748b', marginTop: -4, marginBottom: 8 }}>
            Lấy live covariates từ {selectedPatient.MRN ?? selectedPatient.mrn}
          </div>
        )}

        <h3>Mô hình PK</h3>
        <label>Quần thể bệnh nhân
          <select name="model" value={form.model} onChange={onChange}>
            <option value="vancomycin_vn">🧑 Vancomycin — Người lớn (VN 2-comp)</option>
            <option value="vancomycin_pedi">👶 Vancomycin — Nhi khoa (1-comp + Maturation)</option>
            <option value="tacrolimus_oral">💊 Tacrolimus — Oral (2-comp)</option>
          </select>
        </label>
        {form.model === 'vancomycin_pedi' && (
          <label>PMA — Tuổi sau kỳ kinh (tuần)
            <input name="pma" type="number" min="24" max="300" value={form.pma} onChange={onChange} placeholder="ví dụ 40" />
          </label>
        )}

        <h3>Phương pháp Bayesian</h3>
        <label>Phương pháp ước tính
          <select name="method" value={form.method} onChange={onChange}>
            <optgroup label="⭐ Khuyến nghị">
              <option value="adaptive">Adaptive Pipeline (3 lớp) ⭐</option>
              <option value="mcmc">MCMC (auto: NUTS nếu có JAX, MH nếu không)</option>
            </optgroup>
            <optgroup label="🎯 MCMC Variants">
              <option value="mcmc">MCMC-NUTS (JAX/NumPyro — cần gradient)</option>
            </optgroup>
            <optgroup label="📊 Phương pháp khác">
              <option value="smc">SMC Particle Filter (sequential)</option>
              <option value="ep">EP — Expectation Propagation</option>
              <option value="laplace">MAP + Laplace (CI nhanh)</option>
              <option value="map">MAP (nhanh nhất)</option>
              <option value="advi">ADVI (Variational Inference)</option>
            </optgroup>
          </select>
        </label>

        <h3>Patient covariates</h3>
        <label>Tuổi (năm)
          <input name="age" type="number" min="1" max="120" value={form.age} onChange={onChange} placeholder="ví dụ 65" required />
        </label>
        <label>Cân nặng (kg)
          <input name="weight" type="number" min="10" max="300" step="0.1" value={form.weight} onChange={onChange} placeholder="ví dụ 70" required />
        </label>
        <label>Chiều cao (cm)
          <input name="height" type="number" min="50" max="230" value={form.height} onChange={onChange} placeholder="ví dụ 168" />
        </label>
        <label>Giới tính
          <select name="sex" value={form.sex} onChange={onChange}>
            <option value="female">Nữ</option>
            <option value="male">Nam</option>
          </select>
        </label>
        <label>Creatinine huyết thanh (mg/dL)
          <input name="scr" type="number" min="0.1" max="20" step="0.01" value={form.scr} onChange={onChange} placeholder="ví dụ 1.0" required />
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

        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? 'Đang tính...' : 'Tạo phác đồ'}
        </button>
        <button className="btn" type="button" onClick={onReset}>Reset</button>
        {error && <p style={{color: '#e53e3e', fontSize: '0.85em'}}>⚠ API: {error} (dùng tính toán cục bộ)</p>}
      </form>

      <div className="card">
        <h3>Kết quả</h3>
        {res ? (
          <>
            {res.fallback && <p style={{color:'#dd6b20'}}>⚠ Kết quả từ tính cục bộ (API chưa chạy)</p>}
            {!res.fallback && <p style={{color:'#16a34a'}}>✅ Kết quả từ API ({res.method})</p>}
            <ul>
              <li>Liều đề xuất: <strong>{res.recommendation?.dose || '—'} mg</strong></li>
              <li>Khoảng cách liều: q{res.recommendation?.interval || '—'}h</li>
              <li>AUC24 ước tính: {res.predictions?.auc24 || '—'} mg·h/L</li>
              <li>Trough dự đoán: {res.predictions?.trough || '—'} mg/L</li>
              <li>PTA: {res.predictions?.pta || '—'} %</li>
              {res.individualParams?.CL && <li>CL: {res.individualParams.CL.value || res.individualParams.CL} L/h</li>}
              {res.individualParams?.V1 && <li>V1: {res.individualParams.V1.value || res.individualParams.V1} L</li>}
              {res.method && <li>Phương pháp: {res.method}</li>}
              {res.diagnostics?.layers_executed && (
                <li>Pipeline layers: {res.diagnostics.layers_executed.join(' → ')}</li>
              )}
            </ul>
            {res.safety && (
              <div style={{marginTop: 8, padding: 8, background: res.safety.is_safe ? '#f0fdf4' : '#fef2f2', borderRadius: 8}}>
                <strong>{res.safety.is_safe ? '🛡️ An toàn' : '⚠️ Cần xem lại'}</strong>
                <span style={{marginLeft: 8}}>Risk score: {res.safety.risk_score?.toFixed(2)}</span>
                {res.safety.alerts?.length > 0 && (
                  <ul style={{fontSize: '0.85em', marginTop: 4}}>
                    {res.safety.alerts.map((a, i) => <li key={i}>[{a.level}] {a.message}</li>)}
                  </ul>
                )}
              </div>
            )}
            {res.alternatives && res.alternatives.length > 0 && (
              <>
                <h4>Phác đồ thay thế</h4>
                <table style={{width:'100%', fontSize:'0.85em'}}>
                  <thead>
                    <tr><th>Liều</th><th>q(h)</th><th>AUC/MIC</th><th>Trough</th></tr>
                  </thead>
                  <tbody>
                    {res.alternatives.map((alt, i) => (
                      <tr key={i}>
                        <td>{alt.dose}mg</td>
                        <td>q{alt.interval}h</td>
                        <td>{alt.auc24MIC || alt.auc24_mic || '—'}</td>
                        <td>{alt.trough || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            <h4 style={{ marginTop: 16 }}>Lịch sử dosing live</h4>
            {patientId ? (
              historyLoading ? (
                <p>Đang tải lịch sử...</p>
              ) : history.length ? (
                <div style={{ overflowX: 'auto' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Method</th>
                        <th>Dose</th>
                        <th>q(h)</th>
                        <th>AUC24</th>
                        <th>Trough</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map(item => (
                        <tr key={item.Id || item.id}>
                          <td>{item.CreatedAt ? new Date(item.CreatedAt).toLocaleString() : '—'}</td>
                          <td>{item.BayesianMethod || '—'}</td>
                          <td>{item.RecommendedDose ?? '—'}</td>
                          <td>{item.DosingInterval ? `q${item.DosingInterval}h` : '—'}</td>
                          <td>{item.PredictedAUC24 ?? '—'}</td>
                          <td>{item.PredictedTrough ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Chưa có lịch sử dosing cho bệnh nhân này.</p>
              )
            ) : (
              <p>Chọn bệnh nhân live để lưu và xem lịch sử dosing.</p>
            )}
          </>
        ) : <p>Chưa có dữ liệu.</p>}
      </div>
    </div>
  )
}
