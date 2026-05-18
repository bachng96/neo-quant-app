import { useState, useRef, useEffect } from 'react'
import { useStore } from '../store/useStore'
import { fmtPrice, fmtVol } from '../utils/format'

// ── Brain SVG icon ────────────────────────────────────────────────────────────
const BrainIcon = ({ size = 16, color = '#8b5cf6' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.14Z"/>
    <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.14Z"/>
  </svg>
)

// ── Signal pill ───────────────────────────────────────────────────────────────
function SigPill({ sig }) {
  const map = {
    LONG:  { bg: 'rgba(0,204,122,0.15)',  color: '#00cc7a', border: 'rgba(0,204,122,0.35)',  label: '▲ LONG'  },
    SHORT: { bg: 'rgba(255,51,85,0.15)',  color: '#ff3355', border: 'rgba(255,51,85,0.35)',  label: '▼ SHORT' },
    WAIT:  { bg: 'rgba(240,168,0,0.15)',  color: '#f0a800', border: 'rgba(240,168,0,0.35)',  label: '◆ WAIT'  },
  }
  const s = map[sig] || map.WAIT
  return (
    <span style={{ display:'inline-flex', alignItems:'center', padding:'2px 8px', borderRadius:4, fontSize:10, fontWeight:700, letterSpacing:'.5px', marginTop:5, background:s.bg, color:s.color, border:`1px solid ${s.border}` }}>
      {s.label}
    </span>
  )
}

// ── Kronos Forecast panel ─────────────────────────────────────────────────────
function KronosPanel() {
  const { kronos, selectedCoin, timeframe } = useStore()
  const k = kronos

  const isLoading = !k
  const isBull = k?.direction === 'bull'
  const predColor = isBull ? '#00cc7a' : '#ff3355'

  return (
    <div style={{ borderTop:'1px solid rgba(255,255,255,0.07)', display:'flex', flexDirection:'column' }}>
      {/* Header */}
      <div style={{ padding:'8px 12px', display:'flex', alignItems:'center', gap:8, borderBottom:'1px solid rgba(255,255,255,0.07)', flexShrink:0 }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#00cc7a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <span style={{ fontSize:12, fontWeight:600, color:'#dce4f0' }}>Kronos Forecast</span>
        <span style={{ marginLeft:'auto', background:'rgba(0,204,122,0.12)', color:'#00cc7a', fontSize:9, padding:'2px 7px', borderRadius:99, border:'1px solid rgba(0,204,122,0.25)', letterSpacing:'.5px' }}>
          AI MODEL
        </span>
      </div>

      {/* Body */}
      <div style={{ padding:'10px 12px', display:'flex', flexDirection:'column', gap:8 }}>

        {/* Main prediction */}
        <div style={{ background:'#111720', border:'1px solid rgba(255,255,255,0.07)', borderRadius:8, padding:'10px 12px' }}>
          <div style={{ fontSize:9, fontWeight:700, color:'#3a4a60', letterSpacing:'1px', textTransform:'uppercase', marginBottom:4 }}>Next Candle · {timeframe}</div>
          {isLoading ? (
            <div style={{ color:'#3a4a60', fontSize:11 }}>Loading...</div>
          ) : (
            <>
              <div style={{ fontSize:22, fontWeight:700, color:predColor, fontFamily:'JetBrains Mono' }}>
                {k.pred_change_pct >= 0 ? '+' : ''}{k.pred_change_pct}%
              </div>
              <div style={{ fontSize:10, color:'#6b7d96', marginTop:2 }}>
                {isBull ? 'Bullish' : 'Bearish'} candle expected
              </div>
              {/* Confidence bar */}
              <div style={{ marginTop:8, background:'rgba(255,255,255,0.06)', borderRadius:3, height:4, overflow:'hidden' }}>
                <div style={{ height:'100%', width:`${k.bull_prob}%`, background:predColor, borderRadius:3, transition:'width 1s ease' }} />
              </div>
            </>
          )}
        </div>

        {/* Probability + target grid */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
          {[
            { label:'Bull Prob', val: k ? `${k.bull_prob}%` : '—', color:'#00cc7a' },
            { label:'Bear Prob', val: k ? `${k.bear_prob}%` : '—', color:'#ff3355' },
            { label:'Target',    val: k?.target_price ? `$${fmtPrice(k.target_price)}` : '—', color:'#2b8fff' },
            { label:'Confidence',val: k ? `${k.confidence}%` : '—', color:'#f0a800' },
          ].map(({ label, val, color }) => (
            <div key={label} style={{ background:'#111720', border:'1px solid rgba(255,255,255,0.07)', borderRadius:7, padding:'8px 10px', textAlign:'center' }}>
              <div style={{ fontSize:16, fontWeight:700, color, fontFamily:'JetBrains Mono' }}>{val}</div>
              <div style={{ fontSize:9, color:'#3a4a60', marginTop:3, textTransform:'uppercase', letterSpacing:'.7px' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* 4-candle forecast row */}
        <div>
          <div style={{ fontSize:9, fontWeight:700, color:'#3a4a60', letterSpacing:'1px', textTransform:'uppercase', marginBottom:6 }}>4-Candle Outlook</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:5 }}>
            {(k?.forecast_4 || Array(4).fill(null)).map((f, i) => {
              const up = f ? f.dir === 'bull' : null
              return (
                <div key={i} style={{ height:32, borderRadius:5, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, background: up === null ? 'rgba(255,255,255,0.04)' : up ? 'rgba(0,204,122,0.15)' : 'rgba(255,51,85,0.15)', border: `1px solid ${up === null ? 'rgba(255,255,255,0.08)' : up ? 'rgba(0,204,122,0.3)' : 'rgba(255,51,85,0.3)'}`, color: up === null ? '#3a4a60' : up ? '#00cc7a' : '#ff3355' }}>
                  {up === null ? '?' : up ? '▲' : '▼'}
                </div>
              )
            })}
          </div>
        </div>

        {/* Model badge */}
        <div style={{ fontSize:9, color:'#3a4a60', textAlign:'center' }}>
          Model: <span style={{ color:'#4a5a70' }}>{k?.model || 'kronos-simulation'}</span>
        </div>
      </div>
    </div>
  )
}

// ── Main right panel (AI + Kronos) ────────────────────────────────────────────
export default function RightPanel() {
  const { aiOpen, toggleAi, selectedCoin, prices, summary, timeframe, apiKey, setApiKey } = useStore()
  const [messages, setMessages] = useState([{
    role: 'system',
    text: 'Live OKX data loaded. Add an Anthropic API key to enable AI chart analysis.',
  }])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const msgsEndRef = useRef(null)

  useEffect(() => { msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  function promptKey() {
    const k = prompt('Anthropic API key (sk-ant-...):', apiKey)
    if (k?.startsWith('sk-')) {
      setApiKey(k)
      localStorage.setItem('nq_api_key', k)
      setMessages(prev => [...prev, { role: 'system', text: '✓ API key saved. Ask me anything about the market.' }])
    } else if (k) {
      alert('Invalid key - must start with sk-ant-')
    }
  }

  async function send() {
    const msg = input.trim()
    if (!msg || loading) return
    setInput('')
    setMessages(prev => [...prev, { role: 'user', text: msg }])
    setLoading(true)

    const key = apiKey || localStorage.getItem('nq_api_key') || ''

    const p = prices[selectedCoin?.instId] || {}
    const s = summary || {}

    try {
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
            ema7: s.ema7, ema30: s.ema30,
            rsi: s.rsi, rsi_signal: s.rsi_signal,
            macd: s.macd, macd_signal: s.macd_signal,
            bb_position: s.bb_position,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessages(prev => [...prev, { role: 'assistant', text: `⚠ ${data.detail || 'Request failed.'}`, signal: null }])
      } else {
        setMessages(prev => [...prev, { role: 'assistant', text: data.text, signal: data.signal }])
      }
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', text: `⚠ Proxy not reachable. Is FastAPI running?\n${e.message}`, signal: null }])
    }
    setLoading(false)
  }

  // Toggle button always visible on the right edge
  const toggleBtn = (
    <button
      onClick={toggleAi}
      title={aiOpen ? 'Hide AI Panel' : 'Show AI Panel'}
      style={{
        position:'absolute', right: aiOpen ? 292 : 8, top:'50%', transform:'translateY(-50%)',
        zIndex:50, width:32, height:32, borderRadius:'50%',
        background:'#182030', border:'1px solid rgba(139,92,246,0.35)',
        display:'flex', alignItems:'center', justifyContent:'center',
        cursor:'pointer', transition:'right .22s ease',
      }}
    >
      <BrainIcon size={16} />
    </button>
  )

  return (
    <>
      {toggleBtn}
      {/* Sliding panel */}
      <div style={{
        width: aiOpen ? 284 : 0,
        transition:'width .22s ease',
        overflow:'hidden', flexShrink:0,
        borderLeft: aiOpen ? '1px solid rgba(255,255,255,0.07)' : 'none',
        background:'#0c1018',
        display:'flex', flexDirection:'column',
      }}>
        {/* ── AI Advisor ── */}
        <div style={{ display:'flex', flexDirection:'column', flex:'0 0 auto', minHeight:0 }}>
          {/* Header */}
          <div style={{ padding:'9px 12px', borderBottom:'1px solid rgba(255,255,255,0.07)', display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
            <BrainIcon size={14} />
            <span style={{ fontSize:12, fontWeight:600, color:'#dce4f0', whiteSpace:'nowrap' }}>AI Advisor</span>
            <span style={{ background:'rgba(139,92,246,0.14)', color:'#8b5cf6', fontSize:9, padding:'2px 7px', borderRadius:99, border:'1px solid rgba(139,92,246,0.25)', letterSpacing:'.3px' }}>Claude</span>
            <button onClick={promptKey} style={{ marginLeft:'auto', padding:'2px 7px', borderRadius:4, border:'1px solid rgba(255,255,255,0.08)', background:'transparent', color:'#3a4a60', cursor:'pointer', fontSize:9, fontFamily:'JetBrains Mono', whiteSpace:'nowrap' }}>⚙ Key</button>
          </div>

          {/* Messages */}
          <div style={{ height:220, overflowY:'auto', padding:'8px 10px', display:'flex', flexDirection:'column', gap:6 }}>
            {messages.map((m, i) => (
              <div key={i} style={{
                padding:'7px 9px', borderRadius:7, fontSize:10.5, lineHeight:1.65,
                background: m.role==='user' ? 'rgba(43,143,255,0.1)' : m.role==='system' ? '#111720' : 'rgba(139,92,246,0.1)',
                border:`1px solid ${m.role==='user' ? 'rgba(43,143,255,0.2)' : m.role==='system' ? 'rgba(255,255,255,0.06)' : 'rgba(139,92,246,0.2)'}`,
                marginLeft: m.role==='user' ? 14 : 0,
              }}>
                {m.text}
                {m.signal && <div><SigPill sig={m.signal} /></div>}
              </div>
            ))}
            {loading && (
              <div style={{ padding:'7px 9px', borderRadius:7, fontSize:10.5, background:'rgba(139,92,246,0.1)', border:'1px solid rgba(139,92,246,0.2)', color:'#3a4a60' }}>
                Analyzing market...
              </div>
            )}
            <div ref={msgsEndRef} />
          </div>

          {/* Input */}
          <div style={{ padding:'8px 10px', borderTop:'1px solid rgba(255,255,255,0.07)', display:'flex', gap:5, flexShrink:0 }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key==='Enter' && send()}
              placeholder="Ask strategy, SL/TP..."
              style={{ flex:1, background:'#111720', border:'1px solid rgba(255,255,255,0.1)', borderRadius:6, padding:'6px 9px', color:'#dce4f0', fontSize:10, fontFamily:'JetBrains Mono', outline:'none', minWidth:0 }}
            />
            <button onClick={send} disabled={loading} style={{ width:30, height:30, background:'#8b5cf6', border:'none', borderRadius:6, color:'#fff', cursor: loading?'default':'pointer', opacity: loading?0.4:1, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, flexShrink:0 }}>▶</button>
          </div>
        </div>

        {/* ── Kronos Forecast ── */}
        <KronosPanel />
      </div>
    </>
  )
}
