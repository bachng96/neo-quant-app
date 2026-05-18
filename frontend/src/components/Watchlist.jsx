import { useEffect } from 'react'
import { useStore, DEFAULT_COINS } from '../store/useStore'
import { fetchAllTickers } from '../hooks/useOKX'
import { fmtPrice, fmtPct, fmtVol, pctColor } from '../utils/format'

export default function Watchlist() {
  const { selectedIndex, selectCoin, prices, updatePrice, marketStats } = useStore()

  useEffect(() => {
    async function refresh() {
      const tickers = await fetchAllTickers()
      const map = {}
      tickers.forEach(t => { map[t.symbol] = t })
      DEFAULT_COINS.forEach(c => { if (map[c.instId]) updatePrice(c.instId, map[c.instId]) })
    }
    refresh()
    const id = setInterval(refresh, 5000)
    return () => clearInterval(id)
  }, [])

  const ms = marketStats || {}
  const fgVal = ms.fear_greed_value
  const fgLabel = ms.fear_greed_label || '—'
  const fgColor = fgVal >= 75 ? '#ff3355' : fgVal >= 55 ? '#f0a800' : fgVal >= 45 ? '#00cc7a' : fgVal >= 25 ? '#f0a800' : '#ff3355'

  const stats = [
    { label: 'BTC Dom', val: ms.btc_dominance ? `${ms.btc_dominance}%` : '—', color: '#f0a800', live: !!ms.btc_dominance },
    { label: 'Total MCap', val: ms.total_market_cap ? `$${fmtVol(ms.total_market_cap)}` : '—', color: '#6b7d96', live: !!ms.total_market_cap },
    { label: 'Fear/Greed', val: fgVal ? `${fgVal} ${fgLabel}` : '—', color: fgColor, live: !!fgVal },
    { label: '24h Vol', val: ms.total_volume_24h ? `$${fmtVol(ms.total_volume_24h)}` : '—', color: '#6b7d96', live: !!ms.total_volume_24h },
  ]

  return (
    <div style={{ width:210, background:'#0c1018', borderRight:'1px solid rgba(255,255,255,0.07)', display:'flex', flexDirection:'column', overflow:'hidden', flexShrink:0 }}>
      <div style={{ padding:'10px 12px 5px', fontSize:9, fontWeight:700, color:'#3a4a60', letterSpacing:'1.5px', textTransform:'uppercase' }}>Watchlist</div>

      <div style={{ flex:1, overflowY:'auto', padding:'4px 8px' }}>
        {DEFAULT_COINS.map((coin, i) => {
          const p = prices[coin.instId] || {}
          const chg = p.change_24h ?? 0
          return (
            <div key={coin.instId} onClick={() => selectCoin(i)} style={{
              display:'flex', alignItems:'center', padding:'7px 8px', borderRadius:8,
              cursor:'pointer', gap:9,
              border:`1px solid ${i===selectedIndex ? 'rgba(255,255,255,0.14)' : 'transparent'}`,
              background: i===selectedIndex ? '#182030' : 'transparent',
              transition:'all .12s', marginBottom:1,
            }}>
              <div style={{ width:28, height:28, borderRadius:'50%', background:coin.bg, color:coin.color, display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:700, flexShrink:0, fontFamily:"'Syne',sans-serif" }}>
                {coin.sym.slice(0,2)}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'#dce4f0', fontFamily:"'Syne',sans-serif" }}>{coin.sym}</div>
                <div style={{ fontSize:10, color:'#6b7d96', marginTop:1 }}>${fmtPrice(p.price)}</div>
              </div>
              <div style={{ fontSize:11, fontWeight:600, color:pctColor(chg), flexShrink:0 }}>
                {fmtPct(chg)}
              </div>
            </div>
          )
        })}
      </div>

      {/* Live market stats */}
      <div style={{ padding:'10px 12px', borderTop:'1px solid rgba(255,255,255,0.07)' }}>
        <div style={{ fontSize:9, fontWeight:700, color:'#3a4a60', letterSpacing:'1.5px', textTransform:'uppercase', marginBottom:8 }}>Market</div>
        {stats.map(({ label, val, color, live }) => (
          <div key={label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'3px 0', fontSize:10 }}>
            <span style={{ color:'#3a4a60', display:'flex', alignItems:'center', gap:5 }}>
              {label}
              {live && <span style={{ width:4, height:4, borderRadius:'50%', background:'#00cc7a', display:'inline-block' }} />}
            </span>
            <b style={{ fontWeight:500, color, fontFamily:'JetBrains Mono' }}>{val}</b>
          </div>
        ))}
      </div>
    </div>
  )
}
