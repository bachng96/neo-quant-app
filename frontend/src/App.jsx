import { useEffect } from 'react'
import { useStore } from './store/useStore'
import { useOKX } from './hooks/useOKX'
import { useWebSocket } from './hooks/useWebSocket'
import Watchlist from './components/Watchlist'
import ChartCanvas from './components/ChartCanvas'
import RightPanel from './components/RightPanel'
import {
  Header, ChartHeader, IndicatorStrip,
  OrderBook, TickerBar, HeatmapPage, ScreenerPage,
} from './components/Panels'

function useLoadApiKey() {
  const setApiKey = useStore(s => s.setApiKey)
  useEffect(() => {
    const saved = localStorage.getItem('nq_api_key')
    if (saved) setApiKey(saved)
  }, [])
}

function TerminalPage() {
  useOKX()
  useWebSocket()

  return (
    <div style={{ display:'grid', gridTemplateColumns:'210px 1fr', height:'100%', overflow:'hidden' }}>
      <Watchlist />

      {/* Centre + right */}
      <div style={{ display:'flex', overflow:'hidden', position:'relative' }}>
        {/* Chart column */}
        <div style={{ display:'flex', flexDirection:'column', flex:1, overflow:'hidden' }}>
          <ChartHeader />
          <IndicatorStrip />
          <ChartCanvas />
        </div>

        {/* Order book strip */}
        <div style={{ width:220, borderLeft:'1px solid rgba(255,255,255,0.07)', flexShrink:0, overflow:'hidden', display:'flex', flexDirection:'column' }}>
          <OrderBook />
        </div>

        {/* AI + Kronos sliding panel */}
        <RightPanel />
      </div>
    </div>
  )
}

export default function App() {
  useLoadApiKey()
  const activeTab = useStore(s => s.activeTab)

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100vh', overflow:'hidden' }}>
      <Header />
      <div style={{ flex:1, overflow:'hidden' }}>
        {activeTab === 'terminal' && <TerminalPage />}
        {activeTab === 'heatmap'  && <HeatmapPage />}
        {activeTab === 'screener' && <ScreenerPage />}
      </div>
      <TickerBar />
    </div>
  )
}
