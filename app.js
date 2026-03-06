function $(s) { return document.querySelector(s) }
function n(v, f) { const x = parseFloat(v); return isFinite(x) ? x : f }

const themeToggle = $('#themeToggle')
const body = document.body
const savedTheme = localStorage.getItem('theme')
if (savedTheme === 'dark') body.classList.add('dark')

themeToggle.addEventListener('click', () => {
  const isDark = body.classList.toggle('dark')
  localStorage.setItem('theme', isDark ? 'dark' : 'light')
})

const form = $('#calcForm')
const resultText = $('#resultText')
const doseKpi = $('#doseKpi')
const intervalKpi = $('#intervalKpi')
const aucKpi = $('#aucKpi')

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

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const age = n($('#age').value, 0)
  const weight = n($('#weight').value, 0)
  const sex = $('#sex').value
  const scr = n($('#scr').value, 0)
  const mic = n($('#mic').value, 1)
  const auc = n($('#auc').value, 400)

  if (!age || !weight || !scr || !mic || !auc) {
    resultText.textContent = 'Vui lòng nhập đủ dữ liệu hợp lệ.'
    doseKpi.textContent = '—'
    intervalKpi.textContent = '—'
    aucKpi.textContent = '—'
    return
  }

  const cl = mockClearance(age, weight, scr, sex)
  const rec = mockDose(auc, mic, cl)
  resultText.textContent = 'Đề xuất minh hoạ dựa trên công thức giả định, không dùng lâm sàng.'
  doseKpi.textContent = rec.perDose + ' mg'
  intervalKpi.textContent = 'q' + rec.interval + 'h'
  aucKpi.textContent = rec.auc + ' mg·h/L'
})

const dsCvBtn = $('#dsCv')
const dsExtBtn = $('#dsExt')
const maeVal = $('#maeVal')
const mapeVal = $('#mapeVal')
const taVal = $('#taVal')
const akiVal = $('#akiVal')
const biasVal = $('#biasVal')
const r2Val = $('#r2Val')
const evalChart = $('#evalChart')

const evalData = {
  cv: {
    mae: 80,
    mape: 12,
    ta: 78,
    aki: 7,
    bias: -2,
    r2: 0.86,
    hist: [2,3,5,7,9,12,16,20,24,28,32,35,35,33,30,26,22,18,14,10,7,5,3,2]
  },
  external: {
    mae: 95,
    mape: 15,
    ta: 72,
    aki: 8,
    bias: -4,
    r2: 0.8,
    hist: [1,2,3,5,7,9,12,15,19,23,27,30,30,28,25,21,17,13,10,7,5,3,2,1]
  }
}

function fmtPct(x) { return x.toFixed(0) + '%' }
function fmt(x) { return x.toFixed ? x.toFixed(0) : x }

function renderMetrics(d) {
  maeVal.textContent = fmt(d.mae) + ' mg'
  mapeVal.textContent = fmtPct(d.mape)
  taVal.textContent = fmtPct(d.ta)
  akiVal.textContent = fmtPct(d.aki)
  biasVal.textContent = (d.bias > 0 ? '+' : '') + fmt(d.bias) + '%'
  r2Val.textContent = d.r2.toFixed(2)
}

function drawHist(values) {
  const w = 600
  const h = 200
  const maxV = Math.max(...values)
  const barW = w / values.length
  const padding = 6
  const bars = values.map((v, i) => {
    const bh = maxV ? (v / maxV) * (h - 20) : 0
    const x = i * barW + padding / 2
    const y = h - bh
    const bw = Math.max(2, barW - padding)
    return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${bw.toFixed(2)}" height="${bh.toFixed(2)}" rx="3" fill="hsla(195, 85%, 55%, 0.8)"></rect>`
  }).join('')
  const mid = w / 2
  const axis = `<line x1="0" y1="${h-0.5}" x2="${w}" y2="${h-0.5}" stroke="var(--border)" stroke-width="1"/><line x1="${mid}" y1="0" x2="${mid}" y2="${h}" stroke="color-mix(in hsl, var(--text) 20%, transparent)" stroke-dasharray="4 4" stroke-width="1"/>`
  evalChart.innerHTML = axis + bars
}

function setDataset(key) {
  const d = key === 'external' ? evalData.external : evalData.cv
  renderMetrics(d)
  drawHist(d.hist)
  dsCvBtn.classList.toggle('active', key !== 'external')
  dsExtBtn.classList.toggle('active', key === 'external')
}

if (dsCvBtn && dsExtBtn && evalChart) {
  dsCvBtn.addEventListener('click', () => setDataset('cv'))
  dsExtBtn.addEventListener('click', () => setDataset('external'))
  setDataset('cv')
}
