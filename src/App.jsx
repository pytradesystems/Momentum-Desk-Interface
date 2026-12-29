import { useEffect, useMemo, useState } from 'react'
import './App.css'

const PAGE_SIZE = 10
const API = window.location.port === '5173'
  ? 'http://127.0.0.1:8000'
  : 'https://momentum-desk.up.railway.app'

const OPTIONS = [
  null,
  { name: 'One-third mix · Noon', info: 'Rank by gain, relative volume and trade count at noon.' },
  { name: 'One-third mix · 3 PM', info: 'Rank by gain, relative volume and trade count at 3 PM.' },
  { name: 'Price gain · Noon', info: 'Rank by price gain at noon.' },
  { name: 'Price gain · 3 PM', info: 'Rank by price gain at 3 PM.' },
  { name: 'Intraday rebound', info: 'Track 20 stocks. Buy on a rebound from a low and allow repeat entries.' },
  { name: 'Top 20 · Noon', info: 'Buy stocks in the watchlist that are up since the open at noon.' },
  { name: 'Top 20 · 3 PM', info: 'Buy stocks in the watchlist that are up since the open at 3 PM.' },
  { name: 'Short-term momentum', info: 'Buy when any 1, 3 or 5 minute gain reaches its threshold.' },
]

const READY = new Set([1, 2, 3, 4, 5, 6, 7, 8])
const SP500 = {
  1: { ranking: 'mix', rankingLabel: 'One-third mix', entry_time: '12:00' },
  2: { ranking: 'mix', rankingLabel: 'One-third mix', entry_time: '15:00' },
  3: { ranking: 'gain', rankingLabel: 'Percent gain', entry_time: '12:00' },
  4: { ranking: 'gain', rankingLabel: 'Percent gain', entry_time: '15:00' },
}
const TOP20 = {
  6: { entry_time: '12:00' },
  7: { entry_time: '15:00' },
}

const DEFAULTS = {
  start: '2024-01-02',
  end: '2026-12-15',
  rise_percent: 0.5,
  minute_1_percent: 0.15,
  minute_3_percent: 0.30,
  minute_5_percent: 0.50,
  trail_percent: 0.25,
  allocation_percent: 10,
  top_n: 10,
  volume_multiple: 2,
  lookback_days: 20,
  ranking: 'mix',
  entry_time: '12:00',
  slippage_bps: 1,
  commission_per_share: 0,
  starting_cash: 100000,
  scan_start: '09:30',
  flatten_time: '15:55',
  breakeven: true,
}

function defaultsFor(option, meta) {
  const dates = {
    start: meta?.default_start || DEFAULTS.start,
    end: meta?.default_end || DEFAULTS.end,
  }
  if (SP500[option]) {
    return {
      ...DEFAULTS,
      ...dates,
      trail_percent: 0.5,
      ranking: SP500[option].ranking,
      entry_time: SP500[option].entry_time,
    }
  }
  if (TOP20[option]) {
    return {
      ...DEFAULTS,
      ...dates,
      trail_percent: 0.5,
      entry_time: TOP20[option].entry_time,
    }
  }
  if (option === 8) {
    return {
      ...DEFAULTS,
      ...dates,
      trail_percent: 0.5,
      allocation_percent: 10,
      minute_1_percent: 0.15,
      minute_3_percent: 0.30,
      minute_5_percent: 0.50,
    }
  }
  return { ...DEFAULTS, ...dates }
}

function isReady(option, mode) {
  return mode === 'back' && READY.has(option)
}

const REASONS = { trail: 'Trailing stop', breakeven: 'Break-even', flatten: 'Market close' }
const FILTERS = {
  win: 'Winners',
  flat: 'Zero P&L',
  loss: 'Losses',
  breakeven: 'Break-even exits',
  trail: 'Trailing stops',
  flatten: 'Market close',
}

function money(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  const sign = value < 0 ? '−' : ''
  return `${sign}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

function usd(value) {
  if (value === null || value === undefined) return '—'
  return `${value > 0 ? '+' : ''}${money(value)}`
}

function pct(value, alreadyPercent = false) {
  if (value === null || value === undefined) return '—'
  const number = alreadyPercent ? value : value * 100
  return `${number > 0 ? '+' : ''}${number.toFixed(2)}%`
}

function tone(value) {
  if (value > 0) return 'positive'
  if (value < 0) return 'negative'
  return 'muted'
}

function labelFor(option) {
  return `Option ${option} · ${OPTIONS[option].name}`
}

function shortDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function Icon({ name, size = 18 }) {
  const paths = {
    lab: 'M9 3h6 M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3 M7 14h10',
    paper: 'M3 3v18h18M8 16v-5m5 5V6m5 10V9',
    moon: 'M21 14a9.5 9.5 0 1 1-11-11A8 8 0 0 0 21 14Z',
    sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.7 2.6Q12 12.7 12 14m0 3h.01',
    down: 'm6 9 6 6 6-6',
    left: 'm15 6-6 6 6 6',
    right: 'm9 6 6 6-6 6',
    check: 'm4 12 5 5 11-11',
    x: 'm6 6 12 12m0-12L6 18',
    sliders: 'M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    date: 'M6 5h12q3 0 3 3v11q0 2-2 2H5q-2 0-2-2V8q0-3 3-3M7 3v4m10-4v4M3 10h18',
    stack: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
    wallet: 'M20 12V9q0-2-2-2H5a2 2 0 1 1 0-4h12M3 5v13q0 2 2 2h13q2 0 2-2v-2m-3-4h4v4h-4a2 2 0 1 1 0-4Z',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9h.01',
    export: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    search: 'M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
    filter: 'M3 5h18M6 12h12M9 19h6',
    play: 'M6 4.7q0-1.2 1.3-.5L20 12 7.3 19.8q-1.3.7-1.3-.5Z',
    stop: 'M7 5h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V7q0-2 2-2z',
  }
  return (
    <svg aria-hidden="true" className="ico" width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" fill="none" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="#6049E9" />
        <path d="M6 28 12.5 13.4 19 25l7-14h5.6L20.8 31h-4.2l-4-7.4-2.1 4.4Z" fill="#fff" />
        <path d="M26 11h5.6l3 17H29Z" fill="#C6BAFF" />
      </svg>
      <span className="brandCopy">
        <span className="wordmark">Momentum <span>Desk</span></span>
        <small>Automated Intraday Trading Platform</small>
      </span>
    </div>
  )
}

function Field({ icon, label, value, onClick }) {
  return (
    <button className="field" type="button" onClick={onClick} title={value}>
      <span className="fieldIcon"><Icon name={icon} size={21} /></span>
      <span><small>{label}</small><b>{value}</b></span>
      <Icon name="down" size={15} />
    </button>
  )
}

function Chart({ points, percent }) {
  const [hover, setHover] = useState(null)
  const chart = useMemo(() => {
    if (!points || points.length < 2) return null
    const width = 720
    const height = 240
    const pad = { left: 58, right: 16, top: 16, bottom: 28 }
    const values = points.map((point) => point.value)
    const low = Math.min(...values)
    const high = Math.max(...values)
    const span = Math.max(high - low, percent ? 0.01 : 1)
    const innerW = width - pad.left - pad.right
    const innerH = height - pad.top - pad.bottom
    const coords = points.map((point, index) => {
      const x = pad.left + (index / (points.length - 1)) * innerW
      const y = pad.top + ((high - point.value) / span) * innerH
      return { x, y, point }
    })
    return { width, height, pad, coords, low, high, ticks: [high, (high + low) / 2, low] }
  }, [points, percent])

  if (!chart) return <div className="chart"><div className="chartEmpty">The equity chart appears after a finished run.</div></div>

  const line = chart.coords.map((item) => `${item.x},${item.y}`).join(' ')
  const area = `${line} ${chart.coords.at(-1).x},${chart.height - chart.pad.bottom} ${chart.coords[0].x},${chart.height - chart.pad.bottom}`
  const active = hover == null ? chart.coords.at(-1) : chart.coords[hover]

  return (
    <div
      className="chart"
      onMouseLeave={() => setHover(null)}
      onMouseMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect()
        const ratio = (event.clientX - box.left) / box.width
        setHover(Math.max(0, Math.min(chart.coords.length - 1, Math.round(ratio * (chart.coords.length - 1)))))
      }}
    >
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-label="Account chart">
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--curve)" stopOpacity=".23" />
            <stop offset="94%" stopColor="var(--curve)" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {chart.ticks.map((value) => {
          const y = chart.pad.top + ((chart.high - value) / Math.max(chart.high - chart.low, percent ? 0.01 : 1)) * (chart.height - chart.pad.top - chart.pad.bottom)
          return (
            <g key={value}>
              <line className="plotgrid" x1={chart.pad.left} x2={chart.width - chart.pad.right} y1={y} y2={y} />
              <text x={chart.pad.left - 8} y={y + 4} textAnchor="end">{percent ? `${value.toFixed(1)}%` : money(value, 0)}</text>
            </g>
          )
        })}
        <polygon points={area} fill="url(#area)" />
        <polyline points={line} fill="none" stroke="var(--curve)" strokeWidth="2.05" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={active.x} cy={active.y} r="4.2" fill="var(--curve)" stroke="var(--panel)" strokeWidth="1.5" />
        <text x={chart.pad.left} y={chart.height - 8}>{chart.coords[0].point.label}</text>
        <text x={chart.width - chart.pad.right} y={chart.height - 8} textAnchor="end">{chart.coords.at(-1).point.label}</text>
      </svg>
      {hover != null && (
        <div className="tip" style={{ left: Math.min(280, Math.max(8, (active.x / chart.width) * 100)), top: 12 }}>
          <span>{active.point.label}</span>
          <b>{percent ? pct(active.point.value, true) : money(active.point.value)}</b>
        </div>
      )}
    </div>
  )
}

function Donut({ groups, total, onPick }) {
  const slices = groups.reduce((list, group) => {
    const frac = total ? group.count / total : 0
    const len = frac * 100
    const space = len > 0 && len < 100 ? Math.min(0.74, len * 0.35) : 0
    const angle = list.length ? list[list.length - 1].angle + list[list.length - 1].len : 0
    list.push({ ...group, len, space, angle })
    return list
  }, [])
  return (
    <div className="donut">
      <svg viewBox="0 0 180 180">
        {slices.map((group) => group.count ? (
          <circle
            key={group.key}
            cx="90"
            cy="90"
            r="78"
            fill="none"
            stroke={group.color}
            strokeWidth="17"
            pathLength="100"
            strokeDasharray={`${group.len - group.space} ${100 - group.len + group.space}`}
            strokeDashoffset={`${-(group.angle + group.space / 2)}`}
            onClick={() => onPick(group.key)}
          >
            <title>{`${group.label} · ${group.count}`}</title>
          </circle>
        ) : null)}
        {!total && <circle cx="90" cy="90" r="78" stroke="var(--thin)" fill="none" strokeWidth="17" />}
      </svg>
      <div className="center"><b>{total.toLocaleString()}</b><small>Total trades</small></div>
    </div>
  )
}

export default function App() {
  const [meta, setMeta] = useState(null)
  const [mode, setMode] = useState('back')
  const [option, setOption] = useState(5)
  const [form, setForm] = useState(DEFAULTS)
  const [draft, setDraft] = useState(DEFAULTS)
  const [job, setJob] = useState(null)
  const [trades, setTrades] = useState([])
  const [tradeTotal, setTradeTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [symbol, setSymbol] = useState('')
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState('date')
  const [desc, setDesc] = useState(true)
  const [range, setRange] = useState('All')
  const [kind, setKind] = useState(0)
  const [ring, setRing] = useState(0)
  const [dark, setDark] = useState(() => {
    try { return JSON.parse(localStorage.getItem('momentum_desk_theme')) ?? true } catch { return true }
  })
  const [modal, setModal] = useState(null)
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')

  const available = isReady(option, mode)
  const sp500 = Boolean(SP500[option])
  const top20 = Boolean(TOP20[option])
  const running = job && ['queued', 'running'].includes(job.status)
  const stats = available ? job?.stats : null
  const outcomes = available ? job?.outcomes : null
  const shownTrades = available && job?.status === 'finished' ? trades : []
  const shownTotal = available && job?.status === 'finished' ? tradeTotal : 0
  const pages = Math.max(1, Math.ceil(shownTotal / PAGE_SIZE))

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try { localStorage.setItem('momentum_desk_theme', JSON.stringify(dark)) } catch { /* ignore */ }
  }, [dark])

  useEffect(() => {
    fetch(`${API}/api/meta`)
      .then((response) => {
        if (!response.ok) throw new Error('The backend is not reachable.')
        return response.json()
      })
      .then((data) => {
        setMeta(data)
        setForm((current) => ({ ...current, start: data.default_start, end: data.default_end }))
        setDraft((current) => ({ ...current, start: data.default_start, end: data.default_end }))
      })
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (!job || !['queued', 'running'].includes(job.status)) return undefined
    const timer = setInterval(() => {
      fetch(`${API}/api/backtests/${job.id}`)
        .then((response) => response.json())
        .then(setJob)
        .catch((err) => setError(err.message))
    }, 500)
    return () => clearInterval(timer)
  }, [job])

  useEffect(() => {
    if (!available || !job || job.status !== 'finished') return undefined
    const outcome = ['win', 'loss', 'flat'].includes(filter) ? filter : ''
    const reason = ['trail', 'breakeven', 'flatten'].includes(filter) ? filter : ''
    const query = new URLSearchParams({
      offset: String(page * PAGE_SIZE),
      limit: String(PAGE_SIZE),
      symbol,
      outcome,
      reason,
      sort,
      desc: String(desc),
    })
    fetch(`${API}/api/backtests/${job.id}/trades?${query}`)
      .then((response) => response.json())
      .then((data) => {
        setTrades(data.trades)
        setTradeTotal(data.total)
      })
      .catch((err) => setError(err.message))
    return undefined
  }, [available, job, page, symbol, filter, sort, desc])

  const chartPoints = useMemo(() => {
    if (!stats || !job?.equity) return []
    let points = job.equity.map((point) => ({
      date: point.time.slice(0, 10),
      label: shortDate(point.time.slice(0, 10)),
      equity: point.equity,
    }))
    if (range !== 'All') {
      const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 }[range]
      const end = new Date(`${form.end}T00:00:00Z`)
      end.setUTCMonth(end.getUTCMonth() - months)
      const cut = end.toISOString().slice(0, 10)
      points = points.filter((point) => point.date > cut)
    }
    const startCash = points[0]?.equity ?? form.starting_cash
    let peak = startCash
    return points.map((point) => {
      peak = Math.max(peak, point.equity)
      return {
        ...point,
        value: kind === 2 ? ((point.equity / peak) - 1) * 100
          : kind === 1 ? point.equity - startCash
            : point.equity,
      }
    })
  }, [stats, job, range, kind, form.end, form.starting_cash])

  function openParams(focus) {
    setDraft(form)
    setFormError('')
    setModal(focus ? `params:${focus}` : 'params')
  }

  function updateDraft(name, value) {
    setDraft((current) => ({ ...current, [name]: value }))
  }

  async function runBacktest(nextForm = form) {
    if (!available || running) return
    setError('')
    setFilter('')
    setPage(0)
    setSymbol('')
    const response = await fetch(`${API}/api/backtests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...nextForm,
        option,
        rise_percent: Number(nextForm.rise_percent),
        minute_1_percent: Number(nextForm.minute_1_percent),
        minute_3_percent: Number(nextForm.minute_3_percent),
        minute_5_percent: Number(nextForm.minute_5_percent),
        trail_percent: Number(nextForm.trail_percent),
        allocation_percent: Number(nextForm.allocation_percent),
        top_n: Number(nextForm.top_n),
        volume_multiple: Number(nextForm.volume_multiple),
        lookback_days: Number(nextForm.lookback_days),
        slippage_bps: Number(nextForm.slippage_bps),
        commission_per_share: Number(nextForm.commission_per_share),
        starting_cash: Number(nextForm.starting_cash),
      }),
    })
    const data = await response.json()
    if (!response.ok) {
      setError(data.detail || 'The backtest could not start.')
      return
    }
    setJob(data)
    setModal(null)
  }

  async function applyParams(event) {
    event.preventDefault()
    if (draft.end < draft.start) {
      setFormError('Select an end date on or after the start.')
      return
    }
    setForm(draft)
    if (available) await runBacktest(draft)
    else setModal(null)
  }

  async function stopBacktest() {
    if (!job) return
    const response = await fetch(`${API}/api/backtests/${job.id}/cancel`, { method: 'POST' })
    setJob(await response.json())
  }

  function chooseOption(next) {
    const nextForm = defaultsFor(next, meta)
    setOption(next)
    setForm(nextForm)
    setDraft(nextForm)
    setJob(null)
    setTrades([])
    setTradeTotal(0)
    setModal(null)
    setPage(0)
    setFilter('')
    setSymbol('')
    setError('')
  }

  const statusText = mode === 'paper' ? 'Not available' : running ? 'Running' : job?.status === 'finished' && available ? 'Completed' : available ? 'Ready' : 'Not available'
  const statusClass = running || (job?.status === 'finished' && available) ? 'completed' : 'demo'
  const ending = stats?.ending_equity
  const change = stats ? stats.return_pct * 100 : 0
  const groups = ring
    ? [
        ['breakeven', 'Break-even', outcomes?.breakeven || 0, '#7362ed'],
        ['trail', 'Trailing stop', outcomes?.trail || 0, '#24b098'],
        ['flatten', 'Market close', outcomes?.flatten || 0, '#dfa046'],
      ]
    : [
        ['win', 'Winning', outcomes?.win || 0, '#22b394'],
        ['flat', 'Zero P&L', outcomes?.flat || 0, '#a59af5'],
        ['loss', 'Losing', outcomes?.loss || 0, '#f2757e'],
      ]

  return (
    <>
      <header>
        <div className="wrap nav">
          <Logo />
          <nav className="tabs" aria-label="Trading mode">
            <button type="button" className={mode === 'back' ? 'selected' : ''} aria-pressed={mode === 'back'} onClick={() => setMode('back')}><Icon name="lab" size={19} />Backtesting</button>
            <button type="button" className={mode === 'paper' ? 'selected' : ''} aria-pressed={mode === 'paper'} onClick={() => setMode('paper')}><Icon name="paper" size={19} />Paper trading</button>
          </nav>
          <div className="tools">
            <button className="icon" type="button" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setDark((value) => !value)}><Icon name={dark ? 'sun' : 'moon'} size={20} /></button>
            <button className="icon" type="button" aria-label="Workspace help" onClick={() => setModal('help')}><Icon name="help" size={20} /></button>
          </div>
        </div>
      </header>

      <main className="wrap">
        {mode === 'paper' ? (
          <div className="paperShell">
            <div className="heading between paperHead">
              <div className="row titleRow"><h1>Paper trading</h1><span className="status demo"><i />Not available</span></div>
              <div className="headBtns">
                <button className="btn primary" type="button" disabled><Icon name="play" size={16} />Play replay</button>
              </div>
            </div>
            <section className="card config" aria-label="Run settings">
              <Field icon="stack" label="Strategy" value={labelFor(option)} onClick={() => setModal('strategy')} />
              <Field icon="date" label="Replay date" value={shortDate(form.start)} onClick={() => openParams('start')} />
              <Field icon="wallet" label="Starting capital" value={money(form.starting_cash, 0)} onClick={() => openParams('cash')} />
              <button className="btn" type="button" onClick={() => openParams()}><Icon name="sliders" size={17} /><span>Parameters</span></button>
            </section>
            <div className="notice"><Icon name="info" /><span><b>Not available yet.</b> Paper trading will use a historical replay later. No orders are sent from this page.</span></div>
            <div className="panels">
              <section className="card equity">
                <h2>Account equity</h2>
                <div className="value">{money(form.starting_cash)}</div>
                <Chart points={[]} />
              </section>
              <section className="card paperInfo">
                <div className="between"><h2>Account summary</h2><Icon name="wallet" size={19} /></div>
                <div className="detail"><span>Available cash</span><b>{money(form.starting_cash)}</b></div>
                <div className="detail"><span>Open positions</span><b>0</b></div>
                <div className="hint">Paper trading is not available yet.</div>
              </section>
            </div>
            <section className="card trades">
              <div className="empty">Paper trading results will appear here later.</div>
            </section>
          </div>
        ) : (
          <>
            <div className="heading between">
              <div className="row titleRow">
                <h1>Backtesting</h1>
                <span className={`status ${statusClass}`}><i />{statusText}</span>
              </div>
              <div className="headBtns">
                {running && <button className="btn" type="button" onClick={stopBacktest}><Icon name="stop" size={16} /><span>Stop</span></button>}
                <button className="btn primary" type="button" disabled={!available || running} onClick={() => runBacktest()}><Icon name="play" size={16} />Run backtest</button>
              </div>
            </div>

            <section className="card config" aria-label="Run settings">
              <Field icon="stack" label="Strategy" value={labelFor(option)} onClick={() => setModal('strategy')} />
              <Field icon="date" label="Date range" value={`${shortDate(form.start)} – ${shortDate(form.end)}`} onClick={() => openParams('start')} />
              <Field icon="wallet" label="Starting capital" value={money(form.starting_cash, 0)} onClick={() => openParams('cash')} />
              <button className="btn" type="button" onClick={() => openParams()}><Icon name="sliders" size={17} /><span>Parameters</span></button>
            </section>

            {!available && <div className="notice"><Icon name="info" /><span>Option {option} is not available yet. Options 1 to 8 can run a backtest.</span></div>}
            {error && <p className="error">{error}</p>}
            {running && (
              <div className="notice runBar">
                <Icon name="info" />
                <span>
                  Running Option {job.option || option} · {job.progress_total ? `${job.progress_done} of ${job.progress_total} sessions` : 'Starting'}
                  <div className="progress"><b style={{ width: `${job.progress_total ? (100 * job.progress_done) / job.progress_total : 8}%` }} /></div>
                </span>
              </div>
            )}

            <div className="panels">
              <section className="card equity">
                <div className="chartHeading">
                  <div>
                    <button className="cardtitle" type="button" onClick={() => setKind((value) => (value + 1) % 3)}>
                      {['Portfolio value', 'Cumulative profit', 'Drawdown'][kind]} <Icon name="down" size={16} />
                    </button>
                    <div className="value">
                      {kind === 2 ? (stats ? pct(-stats.max_drawdown_pct) : '—') : kind === 1 ? (stats ? usd(stats.net_profit) : '—') : (ending != null ? money(ending) : '—')}
                      {stats && kind !== 2 && <span className={`pill ${change < 0 ? 'red' : ''}`}>{change < 0 ? '▼' : '▲'} {Math.abs(change).toFixed(2)}%</span>}
                      {kind === 2 && <span className="sub">Largest drop</span>}
                    </div>
                  </div>
                  {stats && (
                    <div className="periods" aria-label="Chart time range">
                      {['1M', '3M', '6M', '1Y', 'All'].map((item) => (
                        <button key={item} type="button" className={range === item ? 'on' : ''} aria-pressed={range === item} onClick={() => setRange(item)}>{item}</button>
                      ))}
                    </div>
                  )}
                </div>
                <Chart points={chartPoints} percent={kind === 2} />
                <div className="statGrid">
                  <div><span className="metriclabel">Net profit</span><b className={stats ? tone(stats.net_profit) : ''}>{stats ? usd(stats.net_profit) : '—'}</b></div>
                  <div><span className="metriclabel">Max drawdown</span><b className={stats ? 'negative' : ''}>{stats ? pct(-stats.max_drawdown_pct) : '—'}</b></div>
                  <div><span className="metriclabel">Profit factor</span><b>{stats?.profit_factor ? stats.profit_factor.toFixed(2) : '—'}</b></div>
                  <div><span className="metriclabel">Win rate</span><b>{stats ? `${(stats.win_rate * 100).toFixed(1)}%` : '—'}</b></div>
                </div>
              </section>

              <section className="card outcomes">
                <div className="between">
                  <button className="cardtitle" type="button" onClick={() => setRing((value) => (value + 1) % 2)}>
                    {ring ? 'Exit reasons' : 'Trade outcomes'} <Icon name="down" size={16} />
                  </button>
                </div>
                <div className="ringSpace">
                  <Donut
                    total={stats?.trades || 0}
                    onPick={(key) => { setFilter(key); setPage(0) }}
                    groups={groups.map(([key, label, count, color]) => ({ key, label, count, color }))}
                  />
                </div>
                <div className="legends">
                  {groups.map(([key, label, count, color]) => (
                    <button key={key} className="legend" type="button" onClick={() => { setFilter(key); setPage(0) }}>
                      <i style={{ background: color }} />{label}<span>{count.toLocaleString()}</span><b>{stats?.trades ? `${((count / stats.trades) * 100).toFixed(1)}%` : '—'}</b>
                    </button>
                  ))}
                </div>
              </section>
            </div>

            <section className="card trades" aria-label="Results">
              <div className="filterHead">
                <div className="switches">
                  <button type="button" className="on">Trade history<span className="counter">{(stats?.trades || 0).toLocaleString()}</span></button>
                </div>
                <div className="actions">
                  <label className="search">
                    <Icon name="search" size={16} />
                    <input type="search" aria-label="Search trades" placeholder="Search symbol" value={symbol} onChange={(event) => { setSymbol(event.target.value); setPage(0) }} />
                  </label>
                  <button className="btn compact iconMobile" type="button" onClick={() => setModal('filters')}><Icon name="filter" size={16} /><span>Filter</span></button>
                  <button
                    className="btn compact"
                    type="button"
                    disabled={!(job?.status === 'finished' && available)}
                    onClick={() => { window.location.href = `${API}/api/backtests/${job.id}/trades.csv` }}
                  >
                    <Icon name="export" size={16} /><span className="downloadWords">Export</span>
                  </button>
                </div>
              </div>
              {filter && (
                <div style={{ padding: '0 18px 12px' }}>
                  <button className="chip" type="button" onClick={() => { setFilter(''); setPage(0) }}>{FILTERS[filter]} · {shownTotal.toLocaleString()} <Icon name="x" size={15} /></button>
                </div>
              )}
              <div className="tableScroll">
                {shownTrades.length ? (
                  <table>
                    <thead>
                      <tr>
                        <th><button type="button" onClick={() => { setSort('symbol'); setDesc(sort === 'symbol' ? !desc : false) }}>Symbol</button></th>
                        <th className="hidePhone"><button type="button" onClick={() => { setSort('date'); setDesc(sort === 'date' ? !desc : true) }}>Date</button></th>
                        <th className="hidePhone">Entry</th>
                        <th className="hidePhone">Exit</th>
                        <th className="hideTablet"><button type="button" onClick={() => { setSort('shares'); setDesc(sort === 'shares' ? !desc : true) }}>Shares</button></th>
                        <th className="hidePhone">Buy price</th>
                        <th className="hidePhone">Sell price</th>
                        <th>Exit reason</th>
                        <th><button type="button" onClick={() => { setSort('pnl'); setDesc(sort === 'pnl' ? !desc : true) }}>Net P&L</button></th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownTrades.map((trade, index) => (
                        <tr className="clickable" tabIndex="0" key={`${trade.date}-${trade.symbol}-${trade.entry_time}-${index}`} onClick={() => setDetail(trade)} onKeyDown={(event) => { if (event.key === 'Enter') setDetail(trade) }}>
                          <td>
                            <div className="symbol">
                              <span className="badge">{trade.symbol.slice(0, 2)}</span>
                              <span><b>{trade.symbol}</b><small className="mobileOnly">{shortDate(trade.date)} · {trade.exit_time}</small></span>
                            </div>
                          </td>
                          <td className="hidePhone">{shortDate(trade.date)}</td>
                          <td className="hidePhone">{trade.entry_time}</td>
                          <td className="hidePhone">{trade.exit_time}</td>
                          <td className="hideTablet">{trade.shares.toLocaleString()}</td>
                          <td className="hidePhone">{money(trade.entry_price, 4)}</td>
                          <td className="hidePhone">{money(trade.exit_price, 4)}</td>
                          <td><span className={`tag ${trade.reason}`}>{REASONS[trade.reason] || trade.reason}</span></td>
                          <td className={tone(trade.pnl)}><b>{usd(trade.pnl)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="empty">{available ? (filter || symbol ? 'No matches. Try a different symbol or filter.' : `No trades yet. Run Option ${option} to see the trade history.`) : 'This option cannot run yet.'}</div>
                )}
              </div>
              {shownTotal > 0 && (
                <div className="pagination between">
                  <span>{(page * PAGE_SIZE + 1).toLocaleString()}–{Math.min(shownTotal, (page + 1) * PAGE_SIZE).toLocaleString()} of {shownTotal.toLocaleString()}</span>
                  <div className="row">
                    <button className="btn" type="button" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((value) => value - 1)}><Icon name="left" size={16} /></button>
                    {page + 1} / {pages}
                    <button className="btn" type="button" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage((value) => value + 1)}><Icon name="right" size={16} /></button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        <footer className="foot between">
          <span>
            {mode === 'paper' ? 'Paper trading is not available yet' : available ? (sp500 || option === 8 ? `Option ${option} · S&P 500` : `Option ${option} · 20 stocks`) : `Option ${option} is not available yet`}
            {' · '}{(Number(form.slippage_bps) / 100).toFixed(2)}% slippage per side · USD · ET
          </span>
          <button className="textLink" type="button" onClick={() => setModal('method')}>How this works</button>
        </footer>
      </main>

      {modal && (
        <div id="overlay" onClick={(event) => { if (event.target.id === 'overlay') setModal(null) }}>
          <div className="dialog" role="dialog" aria-modal="true">
            <div className="between">
              <h2>{modal === 'strategy' ? 'Select strategy' : modal === 'filters' ? 'Filter trades' : modal === 'help' ? 'Using Momentum Desk' : modal === 'method' ? 'How this works' : mode === 'paper' ? 'Paper trading settings' : 'Backtest parameters'}</h2>
              <button className="icon" type="button" aria-label="Close" onClick={() => setModal(null)}><Icon name="x" size={21} /></button>
            </div>
            <div className="body">
              {modal === 'filters' && (
                <>
                  {[['', 'All trades'], ...Object.entries(FILTERS)].map(([key, label]) => (
                    <button key={key || 'all'} className={`opt ${filter === key ? 'selected' : ''}`} type="button" onClick={() => { setFilter(key); setPage(0); setModal(null) }}>
                      <span>{label}</span>
                      {filter === key ? <Icon name="check" size={19} /> : <Icon name="right" size={16} />}
                    </button>
                  ))}
                </>
              )}
              {modal === 'strategy' && (
                <>
                  <p>{mode === 'paper' ? 'Paper trading is not available yet.' : 'Options 1 to 8 can run a backtest.'}</p>
                  {OPTIONS.map((item, index) => index ? (
                    <button key={item.name} className={`opt ${option === index ? 'selected' : ''} ${READY.has(index) ? '' : 'unavailable'}`} type="button" onClick={() => chooseOption(index)}>
                      <span className="num">{index}</span>
                      <span>{`Option ${index} · ${item.name}`}<small>{item.info}</small></span>
                      {option === index ? <Icon name="check" size={19} /> : READY.has(index) ? <Icon name="right" size={16} /> : <span className="tag breakeven">Not available</span>}
                    </button>
                  ) : null)}
                </>
              )}
              {modal === 'help' && (
                <>
                  <h3>Backtesting</h3>
                  <p>Choose Option 1 to 8, set the parameters, and run the backtest.</p>
                  <h3>Viewing results</h3>
                  <p>The chart and statistics cover the finished run. Open a trade to check its prices, or export the trade history as a CSV file.</p>
                  <h3>Paper trading</h3>
                  <p>The paper trading page is in the layout, and it cannot run yet.</p>
                </>
              )}
              {modal === 'method' && (
                <>
                  <h3>Options 1 to 4</h3>
                  <p>These runs use the S&P 500 members that morning. A stock has to be up from 9:30 to the minute before entry, and its volume in that window has to beat the prior average. The top 10 are bought at the entry open. Options 1 and 2 rank by the one-third mix. Options 3 and 4 rank by percent gain. Noon entry is 12:00. Afternoon entry is 3:00.</p>
                  <h3>Option 5</h3>
                  <p>The site runs the Option 5 backtest on the saved minute bars. A buy waits for a rise from the tracked low, then fills at the next minute open. Each buy uses a share of the cash still free. Positions close at 3:55 PM ET, or earlier on an early-close day.</p>
                  <h3>Options 6 and 7</h3>
                  <p>These runs use the same 20-stock list. A stock is bought at the entry open when its price is above the 9:30 open. Cash is split evenly across the names that can be bought. Option 6 buys at 12:00. Option 7 buys at 3:00. A sale uses a 0.50% trail from the high since the buy, or the buy price starting the minute after the buy. Option 7 makes no buys on an early-close day.</p>
                  <h3>Option 8</h3>
                  <p>This run uses the S&P 500 members that morning. Starting at 9:30, a stock qualifies when its close is up at least 0.15% in one minute, 0.30% in three minutes, or 0.50% in five minutes. The buy is the next minute open. Each buy uses a share of the cash still free. After a sale, the stock has to qualify again. Positions close at 3:55 PM ET, or earlier on an early-close day.</p>
                  <h3>Paper trading</h3>
                  <p>The paper trading page is in the layout, and it cannot run yet.</p>
                </>
              )}
              {String(modal).startsWith('params') && (
                <form id="params" onSubmit={applyParams}>
                  <h3>{labelFor(option)}</h3>
                  <p>{OPTIONS[option].info}</p>
                  <div className="hint">{available ? `Change the dates, capital, and Option ${option} settings, then run the backtest.` : 'These settings can be viewed. This choice cannot run yet.'}</div>
                  <div className="formgrid">
                    <label>Start date<input className="input" type="date" value={draft.start} min={meta?.first_session} max={meta?.last_session} onChange={(event) => updateDraft('start', event.target.value)} /></label>
                    {mode === 'back' && <label>End date<input className="input" type="date" value={draft.end} min={meta?.first_session} max={meta?.last_session} onChange={(event) => updateDraft('end', event.target.value)} /></label>}
                    <label>Starting capital ($)<input className="input" type="number" min="100" step="1" value={draft.starting_cash} onChange={(event) => updateDraft('starting_cash', event.target.value)} /></label>
                    {sp500 && (
                      <>
                        <label>Top stocks<input className="input" type="number" min="1" max="50" step="1" value={draft.top_n} onChange={(event) => updateDraft('top_n', event.target.value)} /></label>
                        <label>Ranking<input className="input" type="text" value={SP500[option].rankingLabel} readOnly /></label>
                        <label>Volume multiple<input className="input" type="number" min="0.1" step="0.1" value={draft.volume_multiple} onChange={(event) => updateDraft('volume_multiple', event.target.value)} /></label>
                        <label>Lookback sessions<input className="input" type="number" min="1" max="120" step="1" value={draft.lookback_days} onChange={(event) => updateDraft('lookback_days', event.target.value)} /></label>
                        <label>Trailing stop (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.trail_percent} onChange={(event) => updateDraft('trail_percent', event.target.value)} /></label>
                        <label>Slippage per side (%)<input className="input" type="number" min="0" step="0.01" value={Number(draft.slippage_bps) / 100} onChange={(event) => updateDraft('slippage_bps', Number(event.target.value) * 100)} /></label>
                        <label>Commission per share<input className="input" type="number" min="0" step="0.001" value={draft.commission_per_share} onChange={(event) => updateDraft('commission_per_share', event.target.value)} /></label>
                        <label>Scan start<input className="input" type="time" value={draft.scan_start} onChange={(event) => updateDraft('scan_start', event.target.value)} /></label>
                        <label>Entry<input className="input" type="time" value={draft.entry_time} readOnly /></label>
                        <label>Flatten<input className="input" type="time" value={draft.flatten_time} onChange={(event) => updateDraft('flatten_time', event.target.value)} /></label>
                        <div className="between full">
                          <label className="formlabel">Break-even rule<br /><small>Starts one minute after the buy</small></label>
                          <button className="toggle" type="button" role="switch" aria-checked={draft.breakeven} onClick={() => updateDraft('breakeven', !draft.breakeven)} />
                        </div>
                      </>
                    )}
                    {top20 && (
                      <>
                        <label>Trailing stop (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.trail_percent} onChange={(event) => updateDraft('trail_percent', event.target.value)} /></label>
                        <label>Slippage per side (%)<input className="input" type="number" min="0" step="0.01" value={Number(draft.slippage_bps) / 100} onChange={(event) => updateDraft('slippage_bps', Number(event.target.value) * 100)} /></label>
                        <label>Commission per share<input className="input" type="number" min="0" step="0.001" value={draft.commission_per_share} onChange={(event) => updateDraft('commission_per_share', event.target.value)} /></label>
                        <label>Scan start<input className="input" type="time" value={draft.scan_start} onChange={(event) => updateDraft('scan_start', event.target.value)} /></label>
                        <label>Entry<input className="input" type="time" value={draft.entry_time} readOnly /></label>
                        <label>Flatten<input className="input" type="time" value={draft.flatten_time} onChange={(event) => updateDraft('flatten_time', event.target.value)} /></label>
                        <div className="between full">
                          <label className="formlabel">Break-even rule<br /><small>Starts one minute after the buy</small></label>
                          <button className="toggle" type="button" role="switch" aria-checked={draft.breakeven} onClick={() => updateDraft('breakeven', !draft.breakeven)} />
                        </div>
                      </>
                    )}
                    {option === 8 && (
                      <>
                        <label>1-minute gain (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.minute_1_percent} onChange={(event) => updateDraft('minute_1_percent', event.target.value)} /></label>
                        <label>3-minute gain (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.minute_3_percent} onChange={(event) => updateDraft('minute_3_percent', event.target.value)} /></label>
                        <label>5-minute gain (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.minute_5_percent} onChange={(event) => updateDraft('minute_5_percent', event.target.value)} /></label>
                        <label>Cash per buy (%)<input className="input" type="number" min="0.1" max="100" step="0.1" value={draft.allocation_percent} onChange={(event) => updateDraft('allocation_percent', event.target.value)} /></label>
                        <label>Trailing stop (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.trail_percent} onChange={(event) => updateDraft('trail_percent', event.target.value)} /></label>
                        <label>Slippage per side (%)<input className="input" type="number" min="0" step="0.01" value={Number(draft.slippage_bps) / 100} onChange={(event) => updateDraft('slippage_bps', Number(event.target.value) * 100)} /></label>
                        <label>Commission per share<input className="input" type="number" min="0" step="0.001" value={draft.commission_per_share} onChange={(event) => updateDraft('commission_per_share', event.target.value)} /></label>
                        <label>Scan start<input className="input" type="time" value={draft.scan_start} onChange={(event) => updateDraft('scan_start', event.target.value)} /></label>
                        <label>Flatten<input className="input" type="time" value={draft.flatten_time} onChange={(event) => updateDraft('flatten_time', event.target.value)} /></label>
                        <div className="between full">
                          <label className="formlabel">Break-even rule<br /><small>Starts one minute after the buy</small></label>
                          <button className="toggle" type="button" role="switch" aria-checked={draft.breakeven} onClick={() => updateDraft('breakeven', !draft.breakeven)} />
                        </div>
                      </>
                    )}
                    {option === 5 && (
                      <>
                        <label>Rebound to buy (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.rise_percent} onChange={(event) => updateDraft('rise_percent', event.target.value)} /></label>
                        <label>Cash per buy (%)<input className="input" type="number" min="0.1" max="100" step="0.1" value={draft.allocation_percent} onChange={(event) => updateDraft('allocation_percent', event.target.value)} /></label>
                        <label>Trailing stop (%)<input className="input" type="number" min="0.01" step="0.01" value={draft.trail_percent} onChange={(event) => updateDraft('trail_percent', event.target.value)} /></label>
                        <label>Slippage per side (%)<input className="input" type="number" min="0" step="0.01" value={Number(draft.slippage_bps) / 100} onChange={(event) => updateDraft('slippage_bps', Number(event.target.value) * 100)} /></label>
                        <label>Commission per share<input className="input" type="number" min="0" step="0.001" value={draft.commission_per_share} onChange={(event) => updateDraft('commission_per_share', event.target.value)} /></label>
                        <label>Scan start<input className="input" type="time" value={draft.scan_start} onChange={(event) => updateDraft('scan_start', event.target.value)} /></label>
                        <label>Flatten<input className="input" type="time" value={draft.flatten_time} onChange={(event) => updateDraft('flatten_time', event.target.value)} /></label>
                        <div className="between full">
                          <label className="formlabel">Break-even rule<br /><small>Starts one minute after the buy</small></label>
                          <button className="toggle" type="button" role="switch" aria-checked={draft.breakeven} onClick={() => updateDraft('breakeven', !draft.breakeven)} />
                        </div>
                      </>
                    )}
                  </div>
                  {formError && <p className="error">{formError}</p>}
                </form>
              )}
            </div>
            {String(modal).startsWith('params') && (
              <div className="dialogFoot">
                <button className="textLink" type="button" onClick={() => setDraft(defaultsFor(option, meta))}>Defaults</button>
                <button className="btn" type="button" onClick={() => setModal(null)}>Cancel</button>
                <button className="btn primary" type="submit" form="params" disabled={!available || running}>{available ? 'Run backtest' : 'Not available'}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {detail && (
        <div id="overlay" onClick={(event) => { if (event.target.id === 'overlay') setDetail(null) }}>
          <div className="dialog" role="dialog" aria-modal="true">
            <div className="between"><h2>Trade details</h2><button className="icon" type="button" aria-label="Close" onClick={() => setDetail(null)}><Icon name="x" size={21} /></button></div>
            <div className="body">
              <div className="between"><b>{detail.symbol}</b><b className={tone(detail.pnl)}>{usd(detail.pnl)}</b></div>
              <div className="detail"><span>Trading day</span><b>{shortDate(detail.date)}</b></div>
              <div className="detail"><span>Shares</span><b>{detail.shares.toLocaleString()}</b></div>
              <div className="detail"><span>Buy at {detail.entry_time} ET</span><b>{money(detail.entry_price, 4)}</b></div>
              <div className="detail"><span>Sell at {detail.exit_time} ET</span><b>{money(detail.exit_price, 4)}</b></div>
              <div className="detail"><span>Exit reason</span><b>{REASONS[detail.reason] || detail.reason}</b></div>
              <div className="detail"><span>Return</span><b>{pct(detail.return_pct, true)}</b></div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
