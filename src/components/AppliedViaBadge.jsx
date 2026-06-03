// Small inline pill rendered next to a company name when the application was
// routed through a known third-party channel (e.g. SEEK Applications).
// Adding a new channel = add an entry to APPLIED_VIA_LABELS below + bump the
// classifier's APPLIED_VIA_RULES list.

const APPLIED_VIA_LABELS = {
  seek: { label: 'SEEK', tone: { bg: '#0ea5e918', border: '#0ea5e955', text: '#7dd3fc' } },
}

export default function AppliedViaBadge({ via, size = 'sm' }) {
  const cfg = via ? APPLIED_VIA_LABELS[via] : null
  if (!cfg) return null
  const padding = size === 'xs' ? 'px-1.5 py-[1px] text-[9px]' : 'px-2 py-0.5 text-[10px]'
  return (
    <span
      className={`shrink-0 rounded-full font-semibold uppercase tracking-wide ${padding}`}
      style={{ background: cfg.tone.bg, border: `1px solid ${cfg.tone.border}`, color: cfg.tone.text }}
      title={`Applied via ${cfg.label}`}
    >
      via {cfg.label}
    </span>
  )
}
