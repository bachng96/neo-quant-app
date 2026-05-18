import { useState, useEffect } from 'react'
import { useStore, TIMEFRAMES } from '../store/useStore'
import { fmtPrice, fmtPct, fmtVol, pctColor, rsiColor } from '../utils/format'
import { fetchExtras } from '../hooks/useOKX'

// ── Header ────────────────────────────────────────────────────────────────────
export function Header() {
  const { activeTab, setActiveTab, selectedCoin, prices, wsStatus, apiKey, setApiKey } = useStore()
  const [clock, setClock] = useState('')
  const p = prices[selectedCoin?.instId] || {}

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }))
    }, 1000)
    return () => clearInterval(id)
  }, [])

  function promptKey() {
    const k = prompt('Anthropic API key (sk-ant-...):', apiKey)
    if (k?.startsWith('sk-')) {
      setApiKey(k)
      localStorage.setItem('nq_api_key', k)
      alert('✓ API key saved')
    } else if (k) {
      alert('Invalid key - should start with sk-ant-')
    }
  }

  const tabs = ['Terminal', 'Heatmap', 'Screener']
  const tabIds = ['terminal', 'heatmap', 'screener']

  return (
    <div style={{
      height: 46, background: '#0c1018',
      borderBottom: '1px solid rgba(255,255,255,0.08)',
      display: 'flex', alignItems: 'center', padding: '0 16px', gap: 12, flexShrink: 0,
    }}>
      <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 15, letterSpacing: 1, color: '#2b8fff' }}>
        NEO<span style={{ color: '#00cc7a' }}>QUANT</span>
      </span>

      <div style={{ display: 'flex', gap: 3, marginLeft: 6 }}>
        {tabs.map((t, i) => (
          <button key={t} onClick={() => setActiveTab(tabIds[i])} style={{
            padding: '5px 13px', borderRadius: 6,
            border: `1px solid ${activeTab === tabIds[i] ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.07)'}`,
            background: activeTab === tabIds[i] ? '#182030' : 'transparent',
            color: activeTab === tabIds[i] ? '#dce4f0' : '#6b7d96',
            cursor: 'pointer', fontSize: 11,
            fontFamily: "'Syne', sans-serif", fontWeight: 600, transition: 'all .12s',
          }}>{t}</button>
        ))}
      </div>

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 10, color: wsStatus === 'connected' ? '#00cc7a' : '#3a4a60', display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: wsStatus === 'connected' ? '#00cc7a' : '#3a4a60', boxShadow: wsStatus === 'connected' ? '0 0 6px #00cc7a' : 'none', display: 'inline-block' }} />
          {wsStatus === 'connected' ? 'LIVE' : wsStatus === 'connecting' ? 'CONNECTING...' : 'OFFLINE'}
        </span>
        <span style={{ fontSize: 10, color: '#3a4a60', fontFamily: 'JetBrains Mono' }}>{clock}</span>
        <button onClick={promptKey} style={{
          padding: '3px 10px', borderRadius: 4,
          border: '1px solid rgba(255,255,255,0.08)', background: 'transparent',
          color: '#3a4a60', cursor: 'pointer', fontSize: 10,
          fontFamily: 'JetBrains Mono', transition: 'all .12s',
        }}>Claude Key</button>
      </div>
    </div>
  )
}

// ── Chart Header (pair info + TF buttons) ────────────────────────────────────
export function ChartHeader() {
  const { selectedCoin, prices, timeframe, setTimeframe, candlesLoading } = useStore()
  const p = prices[selectedCoin?.instId] || {}

  return (
    <div style={{ padding: '10px 14px 8px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#0c1018', flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 9, color: '#3a4a60', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 }}>
            {selectedCoin?.sym}/USDT · OKX SWAP
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 22, fontWeight: 700, color: pctColor(p.change_24h), fontFamily: 'JetBrains Mono', letterSpacing: -0.5 }}>
              ${fmtPrice(p.price)}
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: pctColor(p.change_24h) }}>
              {fmtPct(p.change_24h)}
            </span>
          </div>
          <div style={{ fontSize: 10, color: '#3a4a60', marginTop: 3 }}>
            H: <b style={{ color: '#6b7d96' }}>{fmtPrice(p.high_24h)}</b>
            &nbsp;&nbsp;L: <b style={{ color: '#6b7d96' }}>{fmtPrice(p.low_24h)}</b>
            &nbsp;&nbsp;V: <b style={{ color: '#6b7d96' }}>{fmtVol(p.vol_24h)}</b>
          </div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
          {TIMEFRAMES.map(tf => (
            <button key={tf} onClick={() => setTimeframe(tf)} style={{
              padding: '3px 9px', borderRadius: 4,
              border: `1px solid ${timeframe === tf ? '#2b8fff' : 'transparent'}`,
              background: timeframe === tf ? '#2b8fff' : 'transparent',
              color: timeframe === tf ? '#fff' : '#3a4a60',
              cursor: 'pointer', fontSize: 10, fontFamily: 'JetBrains Mono', transition: 'all .12s',
            }}>{tf}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Indicator strip ───────────────────────────────────────────────────────────
export function IndicatorStrip() {
  const { summary, selectedCoin, timeframe } = useStore()
  const [extras, setExtras] = useState(null)
  const s = summary || {}

  useEffect(() => {
    if (!selectedCoin) return
    fetchExtras(selectedCoin.instId).then(setExtras)
    const id = setInterval(() => fetchExtras(selectedCoin.instId).then(setExtras), 30000)
    return () => clearInterval(id)
  }, [selectedCoin?.instId])

  const fr = extras?.fr
  const oi = extras?.oi

  const inds = [
    { label: 'EMA7',  val: fmtPrice(s.ema7),  color: '#00cc7a' },
    { label: 'EMA30', val: fmtPrice(s.ema30), color: '#f0a800' },
    { label: 'RSI',   val: s.rsi?.toFixed(1) ?? '—', color: rsiColor(s.rsi) },
    { label: 'MACD',  val: s.macd != null ? (s.macd >= 0 ? '+' : '') + s.macd?.toFixed(1) : '—', color: s.macd >= 0 ? '#00cc7a' : '#ff3355' },
    { label: 'BB',    val: s.bb_position ?? '—', color: s.bb_position === 'Upper' ? '#ff3355' : s.bb_position === 'Lower' ? '#00cc7a' : '#6b7d96' },
    { label: 'VOL',   val: fmtVol(s.vol),     color: '#6b7d96' },
    { label: 'FR',    val: fr ? (fr.funding_rate * 100).toFixed(4) + '%' : '—', color: fr?.funding_rate >= 0 ? '#f0a800' : '#2b8fff' },
    { label: 'OI',    val: oi ? fmtVol(oi.oi_ccy) : '—', color: '#2b8fff' },
  ]

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 16,
      padding: '0 14px', background: '#07090d',
      borderBottom: '1px solid rgba(255,255,255,0.05)',
      height: 28, overflowX: 'auto', flexShrink: 0,
    }}>
      {inds.map(({ label, val, color }) => (
        <div key={label} style={{ fontSize: 10, whiteSpace: 'nowrap', display: 'flex', gap: 4 }}>
          <span style={{ color: '#3a4a60' }}>{label}</span>
          <b style={{ fontWeight: 500, color }}>{val}</b>
        </div>
      ))}
    </div>
  )
}

// ── Order Book ────────────────────────────────────────────────────────────────
export function OrderBook() {
  const { orderbook } = useStore()
  const asks = [...(orderbook.asks || [])].reverse().slice(0, 7)
  const bids = (orderbook.bids || []).slice(0, 7)
  const maxSize = Math.max(...asks.concat(bids).map(o => o[1] || 0), 1)

  const Row = ({ price, size, side }) => (
    <div style={{ display: 'flex', alignItems: 'center', padding: '2px 10px', gap: 6, position: 'relative' }}>
      <div style={{
        position: 'absolute', top: 0, right: 0, height: '100%',
        width: `${(size / maxSize) * 100}%`,
        background: side === 'ask' ? 'rgba(255,51,85,0.12)' : 'rgba(0,204,122,0.12)',
      }} />
      <span style={{ width: 70, fontSize: 11, fontWeight: 600, color: side === 'ask' ? '#ff3355' : '#00cc7a', position: 'relative', zIndex: 1 }}>
        {fmtPrice(price)}
      </span>
      <span style={{ flex: 1, textAlign: 'right', fontSize: 10, color: '#6b7d96', position: 'relative', zIndex: 1 }}>
        {size?.toFixed(3)}
      </span>
      <span style={{ width: 52, textAlign: 'right', fontSize: 10, color: '#3a4a60', position: 'relative', zIndex: 1 }}>
        {fmtVol(price * size)}
      </span>
    </div>
  )

  const spread = orderbook.asks?.[0]?.[0] - orderbook.bids?.[0]?.[0]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <div style={{ padding: '7px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 9, fontWeight: 700, color: '#3a4a60', letterSpacing: 1, textTransform: 'uppercase' }}>
        Order Book
      </div>
      <div style={{ overflowY: 'auto', flex: 1 }}>
        {asks.map(([p, s]) => <Row key={p} price={p} size={s} side="ask" />)}
        <div style={{ textAlign: 'center', padding: '3px 10px', fontSize: 10, color: '#6b7d96', background: '#111720', borderTop: '1px solid rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          Spread ${spread?.toFixed(2) ?? '—'}
        </div>
        {bids.map(([p, s]) => <Row key={p} price={p} size={s} side="bid" />)}
      </div>
    </div>
  )
}

// ── Ticker bar ────────────────────────────────────────────────────────────────
export function TickerBar() {
  const { prices } = useStore()
  const items = [
    'BTC-USDT-SWAP','ETH-USDT-SWAP','SOL-USDT-SWAP',
    'BNB-USDT-SWAP','XRP-USDT-SWAP','AVAX-USDT-SWAP',
    'DOGE-USDT-SWAP','LINK-USDT-SWAP',
  ]

  const content = items.map(id => {
    const p = prices[id] || {}
    const sym = id.replace('-USDT-SWAP', '')
    return (
      <div key={id} style={{ padding: '0 20px', fontSize: 10, color: '#6b7d96', borderRight: '1px solid rgba(255,255,255,0.05)', display: 'inline-flex', gap: 7, alignItems: 'center', whiteSpace: 'nowrap' }}>
        <strong style={{ color: '#dce4f0' }}>{sym}/USDT</strong>
        ${fmtPrice(p.price)}
        <span style={{ color: pctColor(p.change_24h) }}>{fmtPct(p.change_24h)}</span>
      </div>
    )
  })

  return (
    <div style={{ height: 26, background: '#111720', borderTop: '1px solid rgba(255,255,255,0.05)', overflow: 'hidden', flexShrink: 0 }}>
      <div style={{ display: 'flex', animation: 'scroll 30s linear infinite', whiteSpace: 'nowrap' }}>
        {content}{content}
      </div>
      <style>{`@keyframes scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}`}</style>
    </div>
  )
}

// ── Heatmap page ──────────────────────────────────────────────────────────────
const HM_COINS = [
  { sym: 'BTC', mcap: 1320, chg: 2.51 }, { sym: 'ETH', mcap: 420, chg: 2.66 },
  { sym: 'SOL', mcap: 78, chg: -1.39 },  { sym: 'BNB', mcap: 88, chg: 0.79 },
  { sym: 'XRP', mcap: 67, chg: 1.33 },   { sym: 'AVAX', mcap: 15, chg: -2.21 },
  { sym: 'DOGE', mcap: 24, chg: 6.03 },  { sym: 'LINK', mcap: 11, chg: 2.93 },
  { sym: 'ADA', mcap: 12, chg: 0.82 },   { sym: 'DOT', mcap: 9, chg: 0.55 },
  { sym: 'MATIC', mcap: 8, chg: 0.05 },  { sym: 'UNI', mcap: 6, chg: -1.37 },
  { sym: 'ATOM', mcap: 5, chg: -2.56 },  { sym: 'LTC', mcap: 5, chg: 3.60 },
  { sym: 'NEAR', mcap: 4, chg: 0.68 },
]
const SECTORS = [
  { name: 'Layer 1', chg: 2.8 }, { name: 'DeFi', chg: 1.2 },
  { name: 'AI Tokens', chg: 4.5 }, { name: 'Meme', chg: 6.1 },
  { name: 'Infra', chg: -0.9 }, { name: 'NFT', chg: -2.1 },
  { name: 'GameFi', chg: 3.2 }, { name: 'Oracle', chg: 1.8 },
]

export function HeatmapPage() {
  const { hmTimeframe, setHmTimeframe } = useStore()
  const multiplier = hmTimeframe === '1h' ? 0.3 : hmTimeframe === '4h' ? 0.65 : hmTimeframe === '7d' ? 3.5 : 1

  return (
    <div style={{ padding: 16, overflowY: 'auto', height: '100%', background: '#07090d' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 14, gap: 10 }}>
        <div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 15, fontWeight: 700 }}>Market Heatmap</div>
          <div style={{ fontSize: 10, color: '#3a4a60', marginTop: 2 }}>Color = % change · Size = Market cap</div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
          {['1h','4h','24h','7d'].map(tf => (
            <button key={tf} onClick={() => setHmTimeframe(tf)} style={{
              padding: '4px 11px', borderRadius: 5, fontSize: 11,
              border: `1px solid ${hmTimeframe === tf ? '#2b8fff' : 'rgba(255,255,255,0.08)'}`,
              background: hmTimeframe === tf ? '#2b8fff' : 'transparent',
              color: hmTimeframe === tf ? '#fff' : '#6b7d96', cursor: 'pointer',
              fontFamily: 'JetBrains Mono', transition: 'all .12s',
            }}>{tf}</button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6, marginBottom: 16 }}>
        {HM_COINS.map(c => {
          const chg = c.chg * multiplier
          const isPos = chg >= 0
          const iv = Math.min(1, Math.abs(chg) / 8)
          const bg = isPos
            ? `rgba(0,${Math.floor(80 + 120 * iv)},${Math.floor(50 + 50 * iv)},${0.2 + iv * 0.5})`
            : `rgba(${Math.floor(100 + 100 * iv)},${Math.floor(20 * iv)},${Math.floor(30 * iv)},${0.2 + iv * 0.45})`
          const tc = isPos
            ? `rgb(0,${Math.floor(180 + 75 * iv)},${Math.floor(100 + 55 * iv)})`
            : `rgb(${Math.floor(200 + 55 * iv)},${Math.floor(60 * iv)},${Math.floor(60 + 60 * iv)})`
          return (
            <div key={c.sym} style={{ background: bg, borderRadius: 12, padding: '14px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', minHeight: 88, border: '1px solid transparent', transition: 'all .18s' }}>
              <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 13, color: tc }}>{c.sym}</div>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 700, color: tc, margin: '4px 0' }}>{fmtPct(chg)}</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.45)' }}>${c.mcap}B</div>
            </div>
          )
        })}
      </div>

      <div style={{ fontSize: 9, fontWeight: 700, color: '#3a4a60', letterSpacing: '1.2px', textTransform: 'uppercase', marginBottom: 8 }}>Sector Performance</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
        {SECTORS.map(s => (
          <div key={s.name} style={{ background: '#111720', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8, padding: '10px 12px', textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#3a4a60', marginBottom: 4 }}>{s.name}</div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, color: pctColor(s.chg * multiplier) }}>{fmtPct(s.chg * multiplier)}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Screener page ─────────────────────────────────────────────────────────────
const SCR_COINS = [
  { sym: 'BTC', price: 67040, chg: 2.51 }, { sym: 'ETH', price: 3531, chg: 2.66 },
  { sym: 'SOL', price: 183.57, chg: -1.39 }, { sym: 'BNB', price: 611, chg: 0.79 },
  { sym: 'XRP', price: 0.6311, chg: 1.33 }, { sym: 'AVAX', price: 38.22, chg: -2.21 },
  { sym: 'DOGE', price: 0.1716, chg: 6.03 }, { sym: 'LINK', price: 18.51, chg: 2.93 },
  { sym: 'ADA', price: 0.512, chg: 1.10 }, { sym: 'MATIC', price: 0.734, chg: -0.90 },
]

function genRow(c) {
  const rsi = 35 + Math.random() * 50
  const macd = (Math.random() - 0.4) * 120
  const volR = (0.8 + Math.random() * 2.2).toFixed(2)
  const sigs = ['LONG', 'SHORT', 'WAIT']
  const sig = sigs[Math.floor(Math.random() * 3)]
  const kUp = Math.random() > 0.42
  return { ...c, rsi, macd, volR, sig, kUp }
}

export function ScreenerPage() {
  const [rows, setRows] = useState(() => SCR_COINS.map(genRow))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '14px 18px 12px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#0c1018', flexShrink: 0 }}>
        <div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 15, fontWeight: 700 }}>Scalping Screener</div>
          <div style={{ fontSize: 10, color: '#3a4a60', marginTop: 1 }}>Top setups right now</div>
        </div>
        <button onClick={() => setRows(SCR_COINS.map(genRow))} style={{ marginLeft: 'auto', padding: '5px 12px', borderRadius: 5, border: '1px solid rgba(255,255,255,0.08)', background: 'transparent', color: '#2b8fff', cursor: 'pointer', fontSize: 11, fontFamily: 'JetBrains Mono', transition: 'all .12s' }}>
          ↻ Refresh
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
              {['Pair','Price','24h %','RSI','MACD','Vol/Avg','Signal','Kronos'].map(h => (
                <th key={h} style={{ padding: '8px 14px', textAlign: 'left', fontSize: 9, fontWeight: 700, color: '#3a4a60', letterSpacing: '1.2px', textTransform: 'uppercase', background: '#0c1018', position: 'sticky', top: 0 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.sym + i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <td style={{ padding: '9px 14px', fontFamily: "'Syne', sans-serif", fontWeight: 600, fontSize: 12, color: '#dce4f0' }}>{r.sym}/USDT</td>
                <td style={{ padding: '9px 14px', fontFamily: 'JetBrains Mono', fontSize: 11 }}>${fmtPrice(r.price)}</td>
                <td style={{ padding: '9px 14px', fontFamily: 'JetBrains Mono', fontSize: 11, color: pctColor(r.chg) }}>{fmtPct(r.chg)}</td>
                <td style={{ padding: '9px 14px', fontFamily: 'JetBrains Mono', fontSize: 11, color: rsiColor(r.rsi) }}>{r.rsi.toFixed(1)}</td>
                <td style={{ padding: '9px 14px', fontFamily: 'JetBrains Mono', fontSize: 11, color: r.macd >= 0 ? '#00cc7a' : '#ff3355' }}>{r.macd >= 0 ? '+' : ''}{r.macd.toFixed(1)}</td>
                <td style={{ padding: '9px 14px', fontFamily: 'JetBrains Mono', fontSize: 11, color: parseFloat(r.volR) > 1.5 ? '#f0a800' : '#6b7d96' }}>{r.volR}x</td>
                <td style={{ padding: '9px 14px' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', padding: '3px 9px', borderRadius: 4,
                    fontSize: 10, fontWeight: 700, letterSpacing: '.5px', border: '1px solid',
                    background: r.sig === 'LONG' ? 'rgba(0,204,122,0.12)' : r.sig === 'SHORT' ? 'rgba(255,51,85,0.12)' : 'rgba(240,168,0,0.12)',
                    color: r.sig === 'LONG' ? '#00cc7a' : r.sig === 'SHORT' ? '#ff3355' : '#f0a800',
                    borderColor: r.sig === 'LONG' ? 'rgba(0,204,122,0.35)' : r.sig === 'SHORT' ? 'rgba(255,51,85,0.35)' : 'rgba(240,168,0,0.35)',
                  }}>{r.sig}</span>
                </td>
                <td style={{ padding: '9px 14px', fontSize: 11, fontWeight: 600, color: r.kUp ? '#00cc7a' : '#ff3355' }}>{r.kUp ? '▲ Bull' : '▼ Bear'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
