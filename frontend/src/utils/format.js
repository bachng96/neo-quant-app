// ── Number formatters ─────────────────────────────────────────────────────────

export function fmtPrice(n) {
  if (n === undefined || n === null || isNaN(n)) return '—'
  if (n >= 10000) return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (n >= 100)   return n.toFixed(2)
  if (n >= 1)     return n.toFixed(4)
  return n.toFixed(6)
}

export function fmtPct(n, showSign = true) {
  if (n === undefined || n === null || isNaN(n)) return '—'
  const sign = showSign && n >= 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

export function fmtVol(n) {
  if (!n || isNaN(n)) return '—'
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K'
  return n.toFixed(2)
}

export function fmtTs(ts) {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', hour12: false
  })
}

// ── Color helpers ─────────────────────────────────────────────────────────────

export function pctColor(n) {
  if (!n || isNaN(n)) return 'var(--text2)'
  return n >= 0 ? 'var(--green)' : 'var(--red)'
}

export function rsiColor(rsi) {
  if (!rsi) return 'var(--text2)'
  if (rsi >= 70) return 'var(--red)'
  if (rsi >= 55) return 'var(--green)'
  if (rsi <= 30) return 'var(--red)'
  if (rsi <= 45) return 'var(--amber)'
  return 'var(--text2)'
}

// Liquidation heatmap cell color (intensity 0-1)
export function liqColor(intensity) {
  let r, g, b
  if (intensity < 0.25) {
    r = 0; g = 20; b = Math.floor(100 + 155 * intensity / 0.25)
  } else if (intensity < 0.5) {
    r = 0; g = Math.floor(160 * (intensity - 0.25) / 0.25); b = 255
  } else if (intensity < 0.75) {
    r = 0; g = 160 + Math.floor(95 * (intensity - 0.5) / 0.25); b = Math.floor(255 * (1 - (intensity - 0.5) / 0.25))
  } else if (intensity < 0.9) {
    r = Math.floor(220 * (intensity - 0.75) / 0.15); g = 255; b = 0
  } else {
    r = 255; g = 255; b = Math.floor(255 * (1 - (intensity - 0.9) / 0.1))
  }
  return `rgb(${r},${g},${b})`
}

// ── API base URL ──────────────────────────────────────────────────────────────
// In dev: Vite proxy forwards /api → localhost:8000
// In prod: served from same origin as the app
export const API_BASE = import.meta.env.VITE_API_URL || ''
export const WS_BASE  = import.meta.env.VITE_WS_URL  ||
  (window.location.protocol === 'https:' ? 'wss://' : 'ws://') + window.location.host
