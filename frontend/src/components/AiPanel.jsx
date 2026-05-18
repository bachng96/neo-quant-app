import { useState, useRef, useEffect } from 'react'
import { useStore } from '../store/useStore'
import { fmtPrice } from '../utils/format'

const INITIAL_MSG = {
  role: 'assistant',
  text: 'Live OKX data loaded. Ask me anything about entries, exits, SL/TP, or current market structure.',
  signal: null,
}

const S = {
  panel: (open) => ({
    width: open ? 272 : 0,
    transition: 'width .22s ease',
    overflow: 'hidden',
    borderLeft: open ? '1px solid rgba(255,255,255,0.06)' : 'none',
    background: '#0c1018',
    display: 'flex', flexDirection: 'column',
    flexShrink: 0,
  }),
  toggleBtn: (open) => ({
    position: 'absolute', right: open ? 280 : 8,
    top: '50%', transform: 'translateY(-50%)',
    zIndex: 50, width: 32, height: 32,
    background: '#182030',
    border: '1px solid rgba(139,92,246,0.3)',
    borderRadius: '50%', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer', transition: 'right .22s ease, background .15s',
  }),
  hdr: {
    padding: '9px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)',
    display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
  },
  badge: {
    background: 'rgba(139,92,246,0.14)', color: '#8b5cf6',
    fontSize: 9, padding: '2px 7px', borderRadius: 99,
    border: '1px solid rgba(139,92,246,0.25)', letterSpacing: '.3px',
  },
  msgs: {
    flex: 1, overflowY: 'auto', padding: '8px 10px',
    display: 'flex', flexDirection: 'column', gap: 6,
  },
  msg: (role) => ({
    padding: '7px 9px', borderRadius: 7,
    fontSize: 10.5, lineHeight: 1.65,
    background: role === 'user'
      ? 'rgba(43,143,255,0.1)'
      : role === 'system'
        ? '#111720'
        : 'rgba(139,92,246,0.1)',
    border: `1px solid ${role === 'user' ? 'rgba(43,143,255,0.2)' : role === 'system' ? 'rgba(255,255,255,0.06)' : 'rgba(139,92,246,0.2)'}`,
    marginLeft: role === 'user' ? 16 : 0,
  }),
  sigPill: (sig) => ({
    display: 'inline-flex', alignItems: 'center', gap: 3,
    padding: '2px 7px', borderRadius: 3,
    fontSize: 9, fontWeight: 700, marginTop: 5, letterSpacing: '.5px',
    background: sig === 'LONG' ? 'rgba(0,204,122,0.15)' : sig === 'SHORT' ? 'rgba(255,51,85,0.15)' : 'rgba(240,168,0,0.15)',
    color: sig === 'LONG' ? '#00cc7a' : sig === 'SHORT' ? '#ff3355' : '#f0a800',
    border: `1px solid ${sig === 'LONG' ? 'rgba(0,204,122,0.35)' : sig === 'SHORT' ? 'rgba(255,51,85,0.35)' : 'rgba(240,168,0,0.35)'}`,
  }),
  inpRow: {
    padding: '8px 10px', borderTop: '1px solid rgba(255,255,255,0.06)',
    display: 'flex', gap: 5, flexShrink: 0,
  },
  inp: {
    flex: 1, background: '#111720',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 6, padding: '6px 9px',
    color: '#dce4f0', fontSize: 10,
    fontFamily: "'JetBrains Mono', monospace", outline: 'none',
  },
  sendBtn: {
    width: 30, height: 30, background: '#8b5cf6',
    border: 'none', borderRadius: 6,
    color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 13, transition: 'opacity .15s',
    flexShrink: 0,
  },
}

// Brain icon SVG
const BrainIcon = ({ size = 16, color = '#8b5cf6' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <path d="M15.5 5C14.5 5 13.7 5.4 13.1 6.1 12.8 5.4 12 5 11 5 9.3 5 8 6.3 8 8c0 .2 0 .4.1.6C6.8 9 6 10.1 6 11.5c0 .8.3 1.5.8 2-.5.5-.8 1.2-.8 2C6 17.4 7.3 18.8 9 19c.5 1.2 1.6 2 2.9 2s2.4-.8 2.9-2c1.7-.2 3-1.6 3-3.2 0-.8-.3-1.5-.8-2 .5-.5.8-1.2.8-2 0-1.2-.6-2.2-1.6-2.8.1-.3.1-.7.1-1C16.4 6.3 16 5 15.5 5z"/>
  </svg>
)

export default function AiPanel() {
  const { aiOpen, toggleAi, selectedCoin, prices, summary, timeframe, apiKey, setApiKey } = useStore()
  const [messages, setMessages] = useState([INITIAL_MSG])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const msgsEndRef = useRef(null)

  useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function send() {
    const msg = input.trim()
    if (!msg || loading) return
    setInput('')
    setMessages(prev => [...prev, { role: 'user', text: msg }])
    setLoading(true)

    const key = apiKey || localStorage.getItem('nq_api_key') || ''

    try {
      // Call our FastAPI proxy at /api/ai/chat. The proxy forwards the
      // request server-side so the browser does not call Anthropic directly.
      const p = prices[selectedCoin?.instId] || {}
      const s = summary || {}

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          api_key: key || null,
          context: {
            symbol: selectedCoin?.sym,
            price: p.price,
            change_24h: p.change_24h?.toFixed(2),
            timeframe,
            ema7: s.ema7,
            ema30: s.ema30,
            rsi: s.rsi,
            rsi_signal: s.rsi_signal,
            macd: s.macd,
            macd_signal: s.macd_signal,
            bb_position: s.bb_position,
            funding_rate: s.fr,
            oi: s.oi,
          },
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        // Show the error detail from the proxy (e.g. "Invalid API key")
        setMessages(prev => [...prev, {
          role: 'assistant',
          text: `⚠ ${data.detail || 'Request failed. Check your API key.'}`,
          signal: null,
        }])
        setLoading(false)
        return
      }

      setMessages(prev => [...prev, {
        role: 'assistant',
        text: data.text,
        signal: data.signal,
      }])
    } catch (e) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: `⚠ Cannot reach proxy server. Make sure FastAPI is running on :8000.\n\nError: ${e.message}`,
        signal: null,
      }])
    }

    setLoading(false)
  }

  return (
    <>
      {/* Toggle button — floats on the right side */}
      <button
        style={S.toggleBtn(aiOpen)}
        onClick={toggleAi}
        title={aiOpen ? 'Hide AI Advisor' : 'Show AI Advisor'}
      >
        <BrainIcon size={16} color="#8b5cf6" />
      </button>

      {/* Sliding panel */}
      <div style={S.panel(aiOpen)}>
        <div style={S.hdr}>
          <BrainIcon size={14} />
          <span style={{ fontSize: 12, fontWeight: 600, color: '#dce4f0', whiteSpace: 'nowrap' }}>
            AI Advisor
          </span>
          <div style={S.badge}>Claude</div>
        </div>

        <div style={S.msgs}>
          {messages.map((m, i) => (
            <div key={i} style={S.msg(m.role)}>
              {m.text}
              {m.signal && (
                <div>
                  <span style={S.sigPill(m.signal)}>
                    {m.signal === 'LONG' ? '▲' : m.signal === 'SHORT' ? '▼' : '◆'} {m.signal}
                  </span>
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div style={S.msg('assistant')}>
              <span style={{ color: '#3a4a60' }}>Analyzing market...</span>
            </div>
          )}
          <div ref={msgsEndRef} />
        </div>

        <div style={S.inpRow}>
          <input
            style={S.inp}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send()}
            placeholder="Ask strategy, SL/TP..."
          />
          <button style={{ ...S.sendBtn, opacity: loading ? 0.4 : 1 }} onClick={send} disabled={loading}>
            ▶
          </button>
        </div>
      </div>
    </>
  )
}
