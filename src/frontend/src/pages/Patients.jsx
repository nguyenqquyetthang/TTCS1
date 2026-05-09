import { useEffect, useMemo, useState } from 'react'
import { createPatient, deletePatient, listPatients, updatePatient } from '../api/client'

function normalizeGender(value) {
  const gender = String(value ?? '').trim().toLowerCase()
  if (['1', 'male', 'm', 'nam'].includes(gender)) return 'male'
  if (['2', 'female', 'f', 'nu', 'nữ'].includes(gender)) return 'female'
  return 'unknown'
}

function toDateInputValue(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

function mapPatientToForm(patient) {
  return {
    id: patient.PatientId ?? patient.patientId ?? null,
    mrn: patient.MRN ?? patient.mrn ?? '',
    fullName: patient.FullName ?? patient.fullName ?? patient.name ?? '',
    dateOfBirth: toDateInputValue(patient.DateOfBirth ?? patient.dateOfBirth),
    gender: normalizeGender(patient.Gender ?? patient.gender),
    weight: patient.Weight ?? patient.weight ?? '',
    height: patient.Height ?? patient.height ?? '',
    serumCreatinine: patient.SerumCreatinine ?? patient.serumCreatinine ?? patient.scr ?? '',
    diagnosis: patient.Diagnosis ?? patient.diagnosis ?? '',
  }
}

function buildPayload(form) {
  return {
    mrn: form.mrn.trim(),
    fullName: form.fullName.trim(),
    dateOfBirth: form.dateOfBirth,
    gender: form.gender,
    weight: form.weight,
    height: form.height,
    serumCreatinine: form.serumCreatinine,
    diagnosis: form.diagnosis.trim(),
  }
}

export default function Patients() {
  const [query, setQuery] = useState('')
  const [sexFilter, setSexFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    id: null,
    mrn: '',
    fullName: '',
    dateOfBirth: '',
    gender: 'female',
    weight: '',
    height: '',
    serumCreatinine: '',
    diagnosis: '',
  })
  const pageSize = 5

  async function loadPatients() {
    setLoading(true)
    try {
      const data = await listPatients()
      setRows(Array.isArray(data) ? data : [])
      setError('')
    } catch (err) {
      setRows([])
      setError(err?.message || 'Không tải được dữ liệu bệnh nhân live')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPatients()
  }, [])

  const filtered = useMemo(() => {
    return rows.filter(p =>
      `${p.MRN ?? ''} ${p.FullName ?? ''} ${p.Diagnosis ?? ''}`.toLowerCase().includes(query.toLowerCase()) &&
      (sexFilter === 'all' || normalizeGender(p.Gender ?? p.gender) === sexFilter)
    )
  }, [rows, query, sexFilter])
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const pageData = filtered.slice((page - 1) * pageSize, page * pageSize)

  function openAdd() {
    setForm({
      id: null,
      mrn: '',
      fullName: '',
      dateOfBirth: '',
      gender: 'female',
      weight: '',
      height: '',
      serumCreatinine: '',
      diagnosis: '',
    })
    setShowForm(true)
  }
  function openEdit(p) {
    setForm(mapPatientToForm(p))
    setShowForm(true)
  }
  async function remove(id) {
    if (!window.confirm('Xóa bệnh nhân này khỏi DB live?')) return
    setSaving(true)
    try {
      await deletePatient(id)
      await loadPatients()
    } catch (err) {
      setError(err?.message || 'Không xóa được bệnh nhân')
    } finally {
      setSaving(false)
    }
  }
  function onChange(e) {
    const { name, value } = e.target
    setForm(f => ({ ...f, [name]: value }))
  }
  async function onSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = buildPayload(form)
      if (form.id == null) {
        await createPatient(payload)
      } else {
        await updatePatient(form.id, payload)
      }
      setShowForm(false)
      await loadPatients()
    } catch (err) {
      setError(err?.message || 'Không lưu được dữ liệu bệnh nhân')
    } finally {
      setSaving(false)
    }
  }

  function formatGender(value) {
    const gender = normalizeGender(value)
    if (gender === 'male') return 'Nam'
    if (gender === 'female') return 'Nữ'
    return 'Khác'
  }

  function formatValue(value) {
    if (value === null || value === undefined || value === '') return '—'
    return value
  }

  return (
    <div className="grid">
      <div className="card">
        <h2>Patients</h2>
        <div className="form" style={{ gridTemplateColumns: '1fr 200px auto', alignItems: 'end' }}>
          <label>Search
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search MRN, name, diagnosis" />
          </label>
          <label>Filter
            <select value={sexFilter} onChange={e => setSexFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="unknown">Unknown</option>
            </select>
          </label>
          <button className="btn primary" onClick={openAdd}>Add Patient</button>
        </div>

        {error && (
          <div style={{ margin: '12px 0', padding: 12, borderRadius: 8, background: '#fef2f2', color: '#991b1b' }}>
            {error}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>MRN</th><th>Name</th><th>DOB</th><th>Age</th><th>Sex</th><th>Weight</th><th>Height</th><th>SCr</th><th>Diagnosis</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && pageData.length === 0 && (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', color: '#64748b' }}>No patients found</td>
                </tr>
              )}
              {pageData.map(p => (
                <tr key={p.PatientId || p.MRN}>
                  <td>{formatValue(p.MRN)}</td>
                  <td>{formatValue(p.FullName)}</td>
                  <td>{p.DateOfBirth ? new Date(p.DateOfBirth).toLocaleDateString() : '—'}</td>
                  <td>{formatValue(p.Age)}</td>
                  <td>{formatGender(p.Gender)}</td>
                  <td>{formatValue(p.Weight)}</td>
                  <td>{formatValue(p.Height)}</td>
                  <td>{formatValue(p.SerumCreatinine)}</td>
                  <td>{formatValue(p.Diagnosis)}</td>
                  <td>
                    <button className="btn" onClick={() => openEdit(p)} disabled={saving}>Edit</button>
                    <button className="btn" onClick={() => remove(p.PatientId)} disabled={saving}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1 || loading}>Prev</button>
          <div style={{ alignSelf: 'center' }}>Page {page} / {totalPages}</div>
          <button className="btn" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages || loading}>Next</button>
          {loading && <div style={{ alignSelf: 'center', color: '#64748b' }}>Loading live data...</div>}
        </div>
      </div>

      {showForm && (
        <form className="card form" onSubmit={onSubmit}>
          <h3>{form.id == null ? 'Add Patient' : 'Edit Patient'}</h3>
          <label>MRN <input name="mrn" value={form.mrn} onChange={onChange} required /></label>
          <label>Full Name <input name="fullName" value={form.fullName} onChange={onChange} required /></label>
          <label>Date of Birth <input name="dateOfBirth" type="date" value={form.dateOfBirth} onChange={onChange} required /></label>
          <label>Sex
            <select name="gender" value={form.gender} onChange={onChange}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
          <label>Weight <input name="weight" type="number" step="0.1" value={form.weight} onChange={onChange} required /></label>
          <label>Height <input name="height" type="number" step="0.1" value={form.height} onChange={onChange} required /></label>
          <label>Serum Creatinine <input name="serumCreatinine" type="number" step="0.01" value={form.serumCreatinine} onChange={onChange} required /></label>
          <label>Diagnosis <input name="diagnosis" value={form.diagnosis} onChange={onChange} /></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            <button className="btn" type="button" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  )
}
