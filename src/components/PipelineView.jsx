import { useMemo, useState, useCallback } from 'react'
import { formatDate, daysUntilDeadline } from '../utils/time'
import { STAGE_COLORS } from '../data/mockData'
import AppliedViaBadge from './AppliedViaBadge'

const PROG = ['Applied', 'Online Assessment', 'Video Interview', 'Assessment Centre', 'Offer']
const SHORT = ['Applied', 'OA', 'Interview', 'AC', 'Offer']
const COLORS = ['#6b7280', '#3b82f6', '#6c63ff', '#a855f7', '#22c55e']
const STALE_THRESHOLD_DAYS = 14
// Stuck >= 45 days at "Applied" is treated as ghosted: hidden from the action
// queue by default but surfaced behind a toggle so the list stays actionable.
const GHOSTED_THRESHOLD_DAYS = 45
const URGENCY_RANK = { high: 3, medium: 2, normal: 1, low: 0 }
const ACTION_QUEUE_LIMIT = 6
const DISMISS_STORAGE_KEY = 'trackr-action-dismissed'
const DISMISS_TTL_MS = 30 * 86400000

function loadDismissed() {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const now = Date.now()
    const cleaned = {}
    for (const [id, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts < DISMISS_TTL_MS) cleaned[id] = ts
    }
    return cleaned
  } catch {
    return {}
  }
}

function saveDismissed(map) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // localStorage unavailable (private mode / quota) — silently ignore.
  }
}

function getMaxIdx(app) {
  let max = 0
  for (const s of [app.stage, ...(app.history || []).map(h => h.stage)]) {
    const idx = PROG.indexOf(s)
    if (idx > max) max = idx
  }
  return max
}

// Smooth bezier band between two column positions
function bandPath(x0, x1, y0top, y0bot, y1top, y1bot) {
  const cp = (x0 + x1) / 2
  return [
    `M ${x0} ${y0top}`,
    `C ${cp} ${y0top} ${cp} ${y1top} ${x1} ${y1top}`,
    `L ${x1} ${y1bot}`,
    `C ${cp} ${y1bot} ${cp} ${y0bot} ${x0} ${y0bot}`,
    'Z',
  ].join(' ')
}

function SankeyChart({ reached, total }) {
  const W = 640
  const H = 180
  const NODE_W = 18
  const TOP = 30
  const MAX_BAR = H - TOP - 50
  const COL_GAP = 148

  const xs = PROG.map((_, i) => 36 + i * COL_GAP)
  // bar heights proportional (min 5px so zero-count stages still draw a sliver)
  const bh = reached.map(n => n === 0 ? 0 : Math.max(5, (n / total) * MAX_BAR))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      <defs>
        {COLORS.map((c, i) => (
          <linearGradient key={i} id={`fg${i}`} x1="0" x2="1">
            <stop offset="0%" stopColor={c} stopOpacity="0.35" />
            <stop offset="100%" stopColor={c} stopOpacity="0.15" />
          </linearGradient>
        ))}
        {/* dropout gradient — fades downward */}
        <linearGradient id="dropGrad" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#ef4444" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* ── flow bands between stages ── */}
      {reached.slice(0, -1).map((_, i) => {
        const nextN = reached[i + 1]
        if (nextN === 0) return null
        // flow at 'from' side = proportional height of nextN
        const fh = (nextN / total) * MAX_BAR
        const x0 = xs[i] + NODE_W
        const x1 = xs[i + 1]
        return (
          <path
            key={`flow-${i}`}
            d={bandPath(x0, x1, TOP, TOP + fh, TOP, TOP + bh[i + 1])}
            fill={`url(#fg${i + 1})`}
          />
        )
      })}

      {/* ── dropout bands (apps that didn't continue) ── */}
      {reached.slice(0, -1).map((fromN, i) => {
        const toN = reached[i + 1]
        const drop = fromN - toN
        if (drop === 0) return null
        const fh = (toN / total) * MAX_BAR   // band that "continues"
        const dropH = bh[i] - fh             // leftover height = dropout
        if (dropH <= 0) return null
        const x0 = xs[i] + NODE_W
        const yTop = TOP + fh
        const yBot = TOP + bh[i]
        const cp = x0 + 16
        return (
          <g key={`drop-${i}`}>
            {/* dropout band curving downward */}
            <path
              d={[
                `M ${x0} ${yTop}`,
                `C ${cp} ${yTop} ${cp} ${yBot + 24} ${x0 + 6} ${H - 22}`,
                `L ${x0 - 2} ${H - 22}`,
                `C ${cp - 10} ${yBot + 20} ${x0 - 4} ${yTop + 4} ${x0} ${yTop}`,
                'Z',
              ].join(' ')}
              fill="url(#dropGrad)"
            />
            {/* dropout count label */}
            <text
              x={xs[i] + NODE_W / 2}
              y={H - 6}
              textAnchor="middle"
              fontSize={9}
              fill="#ef444488"
            >
              -{drop}
            </text>
          </g>
        )
      })}

      {/* ── node bars ── */}
      {PROG.map((stage, i) => {
        const n = reached[i]
        if (bh[i] === 0) return null
        return (
          <g key={stage}>
            <rect x={xs[i]} y={TOP} width={NODE_W} height={bh[i]} fill={COLORS[i]} rx={3} />
            {/* stage label above */}
            <text x={xs[i] + NODE_W / 2} y={TOP - 8} textAnchor="middle" fontSize={9} fill="#6b6b84">
              {SHORT[i]}
            </text>
            {/* count below bar */}
            <text
              x={xs[i] + NODE_W / 2}
              y={TOP + bh[i] + 13}
              textAnchor="middle"
              fontSize={13}
              fontWeight="bold"
              fill="#e2e2e8"
            >
              {n}
            </text>
            {/* conversion % (skip first column) */}
            {i > 0 && n > 0 && (
              <text
                x={xs[i] + NODE_W / 2}
                y={TOP + bh[i] + 25}
                textAnchor="middle"
                fontSize={9}
                fill="#6b6b84"
              >
                {Math.round((n / reached[0]) * 100)}%
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function KPI({ label, value, sub, color = '#e2e2e8' }) {
  return (
    <div className="flex flex-col gap-0.5 px-5 py-4 rounded-xl flex-1"
      style={{ background: '#1e1e28', border: '1px solid #2a2a38' }}>
      <span className="text-2xl font-bold" style={{ color }}>{value}</span>
      <span className="text-xs font-medium" style={{ color: '#e2e2e8' }}>{label}</span>
      {sub && <span className="text-xs" style={{ color: '#6b6b84' }}>{sub}</span>}
    </div>
  )
}

function ActionItem({ title, meta, urgency = 'normal', extraCount = 0, onDismiss, onMarkRejected }) {
  const tone = urgency === 'high'
    ? { bg: '#ef444415', border: '#ef444460', text: '#f87171' }
    : urgency === 'medium'
      ? { bg: '#f59e0b15', border: '#f59e0b55', text: '#f59e0b' }
      : { bg: '#3b82f615', border: '#3b82f655', text: '#60a5fa' }

  return (
    <div
      className="rounded-lg px-3 py-2.5 group"
      style={{ background: '#1e1e28', border: '1px solid #2a2a38' }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium leading-snug min-w-0" style={{ color: '#e2e2e8' }}>{title}</p>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full"
            style={{ background: tone.bg, border: `1px solid ${tone.border}`, color: tone.text }}
          >
            {urgency}
          </span>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              title="Dismiss for 30 days"
              aria-label="Dismiss action"
              className="text-base leading-none w-5 h-5 flex items-center justify-center rounded opacity-50 hover:opacity-100"
              style={{ background: 'transparent', color: '#9ca3af', border: 'none', cursor: 'pointer' }}
            >
              ×
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 mt-1">
        <p className="text-xs min-w-0" style={{ color: '#6b6b84' }}>
          {meta}{extraCount > 0 && (
            <span style={{ color: '#9ca3af' }}> · +{extraCount} more</span>
          )}
        </p>
        {onMarkRejected && (
          <button
            type="button"
            onClick={onMarkRejected}
            title="Mark as Rejected"
            className="text-[10px] font-medium px-2 py-0.5 rounded shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            style={{ background: '#ef444418', color: '#f87171', border: '1px solid #ef444440', cursor: 'pointer' }}
          >
            Mark rejected
          </button>
        )}
      </div>
    </div>
  )
}

export default function PipelineView({ applications, onMove }) {
  const [showGhosted, setShowGhosted] = useState(false)
  const [dismissed, setDismissed] = useState(loadDismissed)

  const dismiss = useCallback((id) => {
    setDismissed(prev => {
      const next = { ...prev, [id]: Date.now() }
      saveDismissed(next)
      return next
    })
  }, [])

  const handleMarkRejected = useCallback((appId) => {
    if (typeof onMove === 'function') onMove(appId, 'Rejected')
  }, [onMove])

  const stats = useMemo(() => {
    const total = applications.length
    if (!total) return null

    const reached = PROG.map((_, i) =>
      applications.filter(a => getMaxIdx(a) >= i).length
    )

    const rejected = applications.filter(a => a.stage === 'Rejected').length
    const offers = applications.filter(a => a.stage === 'Offer').length
    const responseRate = total > 0 ? Math.round((reached[1] / total) * 100) : 0
    const offerRate = total > 0 ? Math.round((offers / total) * 100) : 0
    const stillApplied = applications.filter(a => a.stage === 'Applied').length

    // OA and VI pending/completed breakdown
    const oaPending = applications.filter(a => a.stage === 'Online Assessment' && a.assessmentStatus !== 'completed').length
    const oaDone = applications.filter(a => a.stage === 'Online Assessment' && a.assessmentStatus === 'completed').length
    const viPending = applications.filter(a => a.stage === 'Video Interview' && a.assessmentStatus !== 'completed').length
    const viDone = applications.filter(a => a.stage === 'Video Interview' && a.assessmentStatus === 'completed').length

    // Upcoming deadlines (next 14 days). `now` is intentionally read at every
    // render so countdown/stale badges stay fresh — `useMemo` already gates
    // recomputation on `applications`/state changes.
    // eslint-disable-next-line react-hooks/purity
    const now = Date.now()
    const upcoming = applications
      .filter(a => a.deadline && a.stage !== 'Rejected')
      .map(a => ({ ...a, daysLeft: daysUntilDeadline(a.deadline) }))
      .filter(a => a.daysLeft != null && a.daysLeft >= 0 && a.daysLeft <= 14)
      .sort((a, b) => a.daysLeft - b.daysLeft)

    const stageDurations = PROG.slice(0, -1).map(stage => {
      const durations = applications
        .map(a => {
          const history = a.history || []
          const idx = history.findIndex(h => h.stage === stage)
          if (idx < 0) return null
          const entered = new Date(history[idx].timestamp).getTime()
          if (Number.isNaN(entered)) return null
          const next = history[idx + 1]
          const exited = next ? new Date(next.timestamp).getTime() : now
          if (Number.isNaN(exited) || exited <= entered) return null
          return (exited - entered) / 86400000
        })
        .filter(v => v !== null)

      if (!durations.length) return { stage, avgDays: 0, sample: 0 }
      const avgDays = durations.reduce((sum, d) => sum + d, 0) / durations.length
      return { stage, avgDays, sample: durations.length }
    })

    const bottleneck = stageDurations.reduce((max, cur) => {
      if (!max) return cur
      return cur.avgDays > max.avgDays ? cur : max
    }, null)

    const staleApps = applications
      .map(a => {
        const history = a.history || []
        const latest = history[history.length - 1]
        const lastTs = latest?.timestamp ? new Date(latest.timestamp).getTime() : null
        if (!lastTs || Number.isNaN(lastTs)) return null
        const daysInStage = Math.floor((now - lastTs) / 86400000)
        if (daysInStage < STALE_THRESHOLD_DAYS) return null
        if (a.stage === 'Offer' || a.stage === 'Rejected') return null
        return { ...a, daysInStage }
      })
      .filter(Boolean)
      .sort((a, b) => b.daysInStage - a.daysInStage)

    // Apps stuck a long time at "Applied" are likely ghosted — by default we
    // hide them from the action queue so the queue stays signal-rich.
    const isGhosted = (a) => a.stage === 'Applied' && a.daysInStage >= GHOSTED_THRESHOLD_DAYS
    const ghostedCount = staleApps.filter(isGhosted).length
    const visibleStale = showGhosted ? staleApps : staleApps.filter(a => !isGhosted(a))

    const rawItems = [
      ...upcoming.map(a => ({
        id: `deadline-${a.id}`,
        appId: a.id,
        company: a.company,
        type: 'deadline',
        urgency: a.daysLeft <= 3 ? 'high' : 'medium',
        title: `${a.company}: deadline approaching`,
        meta: `${a.stage} · due ${formatDate(a.deadline)}`,
        // Smaller sortKey wins (sooner deadline = more urgent).
        sortKey: a.daysLeft,
      })),
      ...visibleStale.map(a => ({
        id: `stale-${a.id}`,
        appId: a.id,
        company: a.company,
        type: 'stale',
        urgency: a.daysInStage >= 21 ? 'high' : 'medium',
        title: `${a.company}: no stage movement`,
        meta: `${a.stage} · stuck for ${a.daysInStage} days`,
        // Negative so longer-stuck items sort first.
        sortKey: -a.daysInStage,
      })),
    ].filter(item => !dismissed[item.id])

    // Group items by company so two Citadel deadlines collapse into one entry
    // with a "+N more" tail instead of dominating the queue.
    const byCompany = new Map()
    for (const item of rawItems) {
      const key = (item.company || '').toLowerCase().trim() || `__app_${item.appId}`
      if (!byCompany.has(key)) byCompany.set(key, [])
      byCompany.get(key).push(item)
    }
    const sortItems = (a, b) => {
      const u = URGENCY_RANK[b.urgency] - URGENCY_RANK[a.urgency]
      if (u !== 0) return u
      return a.sortKey - b.sortKey
    }
    const grouped = []
    for (const items of byCompany.values()) {
      items.sort(sortItems)
      grouped.push({ ...items[0], extraCount: items.length - 1 })
    }
    grouped.sort(sortItems)
    const actionQueue = grouped.slice(0, ACTION_QUEUE_LIMIT)

    return {
      total,
      reached,
      rejected,
      offers,
      responseRate,
      offerRate,
      stillApplied,
      oaPending,
      oaDone,
      viPending,
      viDone,
      upcoming,
      stageDurations,
      bottleneck,
      staleApps,
      ghostedCount,
      actionQueue,
    }
  }, [applications, dismissed, showGhosted])

  if (!stats) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3"
        style={{ color: '#6b6b84' }}>
        <p className="text-sm">No applications yet — add some to see your pipeline.</p>
      </div>
    )
  }

  const {
    total,
    reached,
    rejected,
    offers,
    responseRate,
    offerRate,
    stillApplied,
    oaPending,
    oaDone,
    viPending,
    viDone,
    upcoming,
    stageDurations,
    bottleneck,
    staleApps,
    ghostedCount,
    actionQueue,
  } = stats

  return (
    <div className="flex flex-col gap-5 overflow-y-auto h-full pb-6">
      {/* KPI row */}
      <div className="flex gap-3 flex-wrap">
        <KPI label="Total Applied" value={total} />
        <KPI label="Response Rate" value={`${responseRate}%`} sub="progressed past Applied" color="#f59e0b" />
        <KPI label="Offer Rate" value={`${offerRate}%`} sub={`${offers} offer${offers !== 1 ? 's' : ''}`} color="#22c55e" />
        <KPI label="Rejected" value={rejected} sub={`${Math.round((rejected / total) * 100)}% of total`} color="#ef4444" />
        <KPI label="Awaiting Response" value={stillApplied} sub="still at Applied stage" color="#6b7280" />
      </div>

      {/* Sankey chart */}
      <div className="rounded-2xl px-6 py-5" style={{ background: '#1e1e28', border: '1px solid #2a2a38' }}>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: '#e2e2e8' }}>Application Pipeline</h3>
            <p className="text-xs mt-0.5" style={{ color: '#6b6b84' }}>
              Flow from application to offer · dropouts shown in red below each stage
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap justify-end">
            {PROG.map((s, i) => (
              <div key={s} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS[i] }} />
                <span className="text-xs" style={{ color: '#9ca3af' }}>{SHORT[i]}</span>
              </div>
            ))}
          </div>
        </div>
        <SankeyChart reached={reached} total={total} />
      </div>

      {/* Stage breakdown table */}
      <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #2a2a38' }}>
        <div className="px-5 py-3 text-xs font-semibold uppercase tracking-wide"
          style={{ background: '#1a1a24', color: '#6b6b84', borderBottom: '1px solid #2a2a38' }}>
          Stage Breakdown
        </div>
        {PROG.map((stage, i) => {
          const n = reached[i]
          const prev = i > 0 ? reached[i - 1] : null
          const convRate = prev ? Math.round((n / prev) * 100) : 100
          const dropout = prev ? prev - n : 0
          const isOA = stage === 'Online Assessment'
          const isVI = stage === 'Video Interview'
          const pending = isOA ? oaPending : isVI ? viPending : null
          const done = isOA ? oaDone : isVI ? viDone : null
          const currentCount = isOA ? oaPending + oaDone : isVI ? viPending + viDone : null
          return (
            <div key={stage}
              className="flex items-center gap-4 px-5 py-3"
              style={{ background: '#1e1e28', borderBottom: i < PROG.length - 1 ? '1px solid #2a2a38' : 'none' }}>
              <div className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS[i] }} />
              <span className="text-sm flex-1" style={{ color: '#e2e2e8' }}>{stage}</span>
              <span className="text-sm font-bold w-8 text-right" style={{ color: '#e2e2e8' }}>{n}</span>
              {/* Pending/Done breakdown for OA and VI */}
              {currentCount !== null && currentCount > 0 && (
                <div className="flex items-center gap-1.5">
                  {pending > 0 && (
                    <span className="text-xs px-1.5 py-0.5 rounded-full"
                      style={{ background: '#f59e0b18', color: '#f59e0b' }}>
                      {pending} pending
                    </span>
                  )}
                  {done > 0 && (
                    <span className="text-xs px-1.5 py-0.5 rounded-full"
                      style={{ background: '#22c55e18', color: '#4ade80' }}>
                      {done} done
                    </span>
                  )}
                </div>
              )}
              {prev !== null && (
                <>
                  <span className="text-xs w-16 text-right" style={{ color: '#f59e0b' }}>
                    {convRate}% pass
                  </span>
                  <span className="text-xs w-14 text-right" style={{ color: dropout > 0 ? '#ef444480' : '#6b6b84' }}>
                    {dropout > 0 ? `-${dropout} out` : '—'}
                  </span>
                </>
              )}
              {prev === null && (
                <span className="text-xs w-32 text-right" style={{ color: '#6b6b84' }}>
                  all applications
                </span>
              )}
            </div>
          )
        })}
        {/* Rejected row */}
        <div className="flex items-center gap-4 px-5 py-3"
          style={{ background: '#1e1e28', borderTop: '1px solid #2a2a38' }}>
          <div className="w-2 h-2 rounded-full shrink-0" style={{ background: '#ef4444' }} />
          <span className="text-sm flex-1" style={{ color: '#e2e2e8' }}>Rejected</span>
          <span className="text-sm font-bold w-8 text-right" style={{ color: '#ef4444' }}>{rejected}</span>
          <span className="text-xs w-16 text-right" style={{ color: '#ef444480' }}>
            {Math.round((rejected / total) * 100)}% of total
          </span>
          <span className="text-xs w-14 text-right" style={{ color: '#6b6b84' }}>—</span>
        </div>
      </div>

      {/* Bottleneck + execution panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #2a2a38' }}>
          <div className="px-5 py-3 text-xs font-semibold uppercase tracking-wide"
            style={{ background: '#1a1a24', color: '#6b6b84', borderBottom: '1px solid #2a2a38' }}>
            Stage Velocity (avg days in stage)
          </div>
          <div className="p-4 flex flex-col gap-2.5" style={{ background: '#1e1e28' }}>
            {stageDurations.map(d => (
              <div key={d.stage} className="flex items-center gap-3">
                <span className="text-xs w-36 truncate" style={{ color: '#9ca3af' }}>{d.stage}</span>
                <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: '#2a2a38' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round((d.avgDays / Math.max(1, bottleneck?.avgDays || 1)) * 100))}%`,
                      background: d.stage === bottleneck?.stage ? '#ef4444' : '#6c63ff',
                    }}
                  />
                </div>
                <span className="text-xs font-semibold w-16 text-right" style={{ color: d.stage === bottleneck?.stage ? '#f87171' : '#c4c4d4' }}>
                  {d.avgDays ? `${Math.round(d.avgDays)}d` : '0d'}
                </span>
              </div>
            ))}
            {bottleneck?.avgDays > 0 && (
              <p className="text-xs mt-1" style={{ color: '#f59e0b' }}>
                Bottleneck: {bottleneck.stage} (~{Math.round(bottleneck.avgDays)} days avg)
              </p>
            )}
            {staleApps.length > 0 && (
              <p className="text-xs" style={{ color: '#ef4444' }}>
                {staleApps.length} application{staleApps.length > 1 ? 's are' : ' is'} stale ({STALE_THRESHOLD_DAYS}+ days without movement)
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #2a2a38' }}>
          <div className="px-5 py-3 text-xs font-semibold uppercase tracking-wide"
            style={{ background: '#1a1a24', color: '#6b6b84', borderBottom: '1px solid #2a2a38' }}>
            Action Queue (what to do next)
          </div>
          <div className="p-4 flex flex-col gap-2.5" style={{ background: '#1e1e28' }}>
            {actionQueue.length === 0 ? (
              <p className="text-sm" style={{ color: '#6b6b84' }}>
                {ghostedCount > 0 && !showGhosted
                  ? `No active actions. ${ghostedCount} likely-ghosted application${ghostedCount > 1 ? 's are' : ' is'} hidden.`
                  : 'No urgent actions right now. Keep applying and tracking updates.'}
              </p>
            ) : (
              actionQueue.map(item => (
                <ActionItem
                  key={item.id}
                  title={item.title}
                  meta={item.meta}
                  urgency={item.urgency}
                  extraCount={item.extraCount}
                  onDismiss={() => dismiss(item.id)}
                  onMarkRejected={typeof onMove === 'function' ? () => handleMarkRejected(item.appId) : undefined}
                />
              ))
            )}
            {ghostedCount > 0 && (
              <button
                type="button"
                onClick={() => setShowGhosted(s => !s)}
                className="text-xs mt-1 self-start px-2 py-1 rounded"
                style={{ background: 'transparent', color: '#9ca3af', border: '1px solid #2a2a38', cursor: 'pointer' }}
              >
                {showGhosted ? 'Hide' : 'Show'} {ghostedCount} likely-ghosted (Applied {GHOSTED_THRESHOLD_DAYS}+ days)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming deadlines */}
      {upcoming.length > 0 && (
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #2a2a38' }}>
          <div className="px-5 py-3 text-xs font-semibold uppercase tracking-wide"
            style={{ background: '#1a1a24', color: '#ef4444', borderBottom: '1px solid #2a2a38' }}>
            Upcoming Deadlines — next 14 days
          </div>
          {upcoming.map((a, i) => {
            // eslint-disable-next-line react-hooks/purity
            const daysLeft = a.daysLeft
            const urgent = daysLeft <= 3
            return (
              <div key={a.id}
                className="flex items-center gap-4 px-5 py-3"
                style={{ background: '#1e1e28', borderBottom: i < upcoming.length - 1 ? '1px solid #2a2a38' : 'none' }}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-medium truncate" style={{ color: '#e2e2e8' }}>{a.company}</span>
                    <AppliedViaBadge via={a.appliedVia} size="xs" />
                  </div>
                  {a.role && <span className="text-xs truncate block" style={{ color: '#6b6b84' }}>{a.role}</span>}
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full shrink-0"
                  style={{ background: `${STAGE_COLORS[a.stage]?.border ?? '#6b7280'}20`, color: STAGE_COLORS[a.stage]?.text ?? '#9ca3af' }}>
                  {a.stage}
                </span>
                <span className="text-xs font-medium shrink-0" style={{ color: '#9ca3af' }}>
                  {formatDate(a.deadline)}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full font-medium shrink-0"
                  style={{ background: urgent ? '#ef444420' : '#f59e0b20', color: urgent ? '#ef4444' : '#f59e0b' }}>
                  {daysLeft === 0 ? 'Today' : `${daysLeft}d`}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
