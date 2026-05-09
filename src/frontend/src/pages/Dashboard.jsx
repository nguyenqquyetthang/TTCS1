import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, PieChart, Pie, Cell,
} from 'recharts'
import { healthCheck, listPatients } from '../api/client'

const COLORS = ['#0ea5e9', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6']

function normalizeGender(value) {
  const gender = String(value ?? '').trim().toLowerCase()
  if (['1', 'male', 'm', 'nam'].includes(gender)) return 'male'
  if (['2', 'female', 'f', 'nu', 'nữ'].includes(gender)) return 'female'
  return 'unknown'
}

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function Dashboard() {
  const [apiStatus, setApiStatus] = useState('checking')
  const [patients, setPatients] = useState([])
  const [patientsError, setPatientsError] = useState('')
  const [loadingPatients, setLoadingPatients] = useState(true)

  useEffect(() => {
    healthCheck()
      .then(() => setApiStatus('online'))
      .catch(() => setApiStatus('offline'))

    setLoadingPatients(true)
    listPatients()
      .then(data => {
        setPatients(Array.isArray(data) ? data : [])
        setPatientsError('')
      })
      .catch(err => {
        setPatients([])
        setPatientsError(err?.message || 'Không tải được dữ liệu bệnh nhân live')
      })
      .finally(() => setLoadingPatients(false))
  }, [])

  const normalizedPatients = useMemo(() => {
    return patients.map(patient => {
      const rawAge = Number(patient.Age ?? patient.age ?? 0)
      const createdAtValue = patient.CreatedAt ?? patient.createdAt ?? null
      const createdAt = createdAtValue ? new Date(createdAtValue) : null

      return {
        id: patient.PatientId ?? patient.patientId ?? patient.MRN ?? patient.mrn,
        mrn: patient.MRN ?? patient.mrn ?? '',
        name: patient.FullName ?? patient.fullName ?? patient.name ?? 'Unknown',
        age: Number.isFinite(rawAge) ? rawAge : 0,
        gender: normalizeGender(patient.Gender ?? patient.gender),
        createdAt: createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt : null,
      }
    })
  }, [patients])

  const totalPatients = normalizedPatients.length

  const avgAge = useMemo(() => {
    if (!normalizedPatients.length) return 0
    const sum = normalizedPatients.reduce((acc, patient) => acc + (patient.age || 0), 0)
    return sum / normalizedPatients.length
  }, [normalizedPatients])

  const genderDist = useMemo(() => {
    const male = normalizedPatients.filter(patient => patient.gender === 'male').length
    const female = normalizedPatients.filter(patient => patient.gender === 'female').length
    const unknown = Math.max(0, normalizedPatients.length - male - female)
    return [
      { name: 'Nam', value: male },
      { name: 'Nữ', value: female },
      { name: 'Khác', value: unknown },
    ]
  }, [normalizedPatients])

  const ageBuckets = useMemo(() => {
    const buckets = [
      { label: '0-18', min: 0, max: 18, count: 0 },
      { label: '19-30', min: 19, max: 30, count: 0 },
      { label: '31-45', min: 31, max: 45, count: 0 },
      { label: '46-60', min: 46, max: 60, count: 0 },
      { label: '61+', min: 61, max: Infinity, count: 0 },
    ]

    normalizedPatients.forEach(patient => {
      const bucket = buckets.find(item => patient.age >= item.min && patient.age <= item.max)
      if (bucket) bucket.count += 1
    })

    return buckets.map(({ label, count }) => ({ label, count }))
  }, [normalizedPatients])

  const patientsDaily = useMemo(() => {
    const today = new Date()
    const buckets = []

    for (let offset = 13; offset >= 0; offset -= 1) {
      const day = new Date(today)
      day.setDate(today.getDate() - offset)
      buckets.push({
        key: toDateKey(day),
        day: `D-${offset}`,
        count: 0,
      })
    }

    normalizedPatients.forEach(patient => {
      if (!patient.createdAt) return
      const bucket = buckets.find(item => item.key === toDateKey(patient.createdAt))
      if (bucket) bucket.count += 1
    })

    return buckets.map(({ day, count }) => ({ day, count }))
  }, [normalizedPatients])

  const recentPatients = useMemo(() => {
    return [...normalizedPatients]
      .sort((a, b) => {
        const left = a.createdAt ? a.createdAt.getTime() : 0
        const right = b.createdAt ? b.createdAt.getTime() : 0
        return right - left
      })
      .slice(0, 5)
  }, [normalizedPatients])

  const todayPatientCount = useMemo(() => {
    const today = toDateKey(new Date())
    return normalizedPatients.filter(patient => patient.createdAt && toDateKey(patient.createdAt) === today).length
  }, [normalizedPatients])

  const cards = [
    {
      label: 'API Status',
      value: apiStatus === 'online' ? '✅ Online' : apiStatus === 'offline' ? '❌ Offline' : '⏳ Checking...',
      color: apiStatus === 'online' ? '#22c55e' : '#ef4444',
    },
    {
      label: 'Bệnh nhân live',
      value: loadingPatients ? '...' : String(totalPatients),
      sub: 'Lấy trực tiếp từ /api/patients',
    },
    {
      label: 'Tuổi trung bình',
      value: loadingPatients ? '...' : totalPatients ? avgAge.toFixed(1) : '0.0',
      sub: 'Tính từ dữ liệu DB',
    },
    {
      label: 'BN tạo hôm nay',
      value: loadingPatients ? '...' : String(todayPatientCount),
      sub: 'Số bản ghi mới nhất trong ngày',
    },
  ]

  return (
    <div className="grid">
      {patientsError && (
        <div className="card" style={{ borderLeft: '4px solid #ef4444', color: '#b91c1c' }}>
          {patientsError}
        </div>
      )}

      <div className="grid two">
        {cards.map(card => (
          <div className="card" key={card.label}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <div style={{ color: '#475569', fontSize: 13 }}>{card.label}</div>
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: card.color || '#1e293b' }}>{card.value}</div>
            {card.sub && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{card.sub}</div>}
          </div>
        ))}
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Phân bố tuổi bệnh nhân live</h3>
          <p style={{ fontSize: '0.8em', color: '#666' }}>
            Dữ liệu được lấy trực tiếp từ backend qua Docker/Kết nối live
          </p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={ageBuckets}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" fontSize={11} />
              <YAxis />
              <Tooltip />
              <Bar dataKey="count" fill="#0ea5e9" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h3>Phân bố giới tính live</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie
                data={genderDist}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {genderDist.map((_, idx) => (
                  <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Số bệnh nhân mới theo ngày</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={patientsDaily}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="count" fill="#14b8a6" name="Bệnh nhân" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h3>Bệnh nhân gần nhất</h3>
          {loadingPatients ? (
            <div style={{ color: '#64748b', fontSize: 13 }}>Đang tải dữ liệu live...</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>MRN</th>
                    <th>Họ tên</th>
                    <th>Tuổi</th>
                    <th>Giới tính</th>
                    <th>Created At</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPatients.map(patient => (
                    <tr key={patient.id || `${patient.mrn}-${patient.name}`}>
                      <td>{patient.mrn || '—'}</td>
                      <td>{patient.name}</td>
                      <td>{patient.age || '—'}</td>
                      <td>{patient.gender}</td>
                      <td>{patient.createdAt ? patient.createdAt.toLocaleDateString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
