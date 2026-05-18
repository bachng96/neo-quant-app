import { useEffect, useCallback } from 'react'
import { useStore } from '../store/useStore'
import { API_BASE } from '../utils/format'

async function apiFetch(path) {
  const res = await fetch(`${API_BASE}${path}`)
  if (!res.ok) throw new Error(`API ${res.status}`)
  return res.json()
}

export function useOKX() {
  const { selectedCoin, timeframe, setCandles, setCandlesLoading, updatePrice, setKronos, setMarketStats } = useStore()

  const fetchCandles = useCallback(async () => {
    if (!selectedCoin) return
    setCandlesLoading(true)
    try {
      const data = await apiFetch(`/api/candles/${selectedCoin.instId}?bar=${timeframe}&limit=200`)
      setCandles(data.candles, data.indicators, data.summary)
    } catch (e) { console.error('Candles:', e) }
    finally { setCandlesLoading(false) }
  }, [selectedCoin?.instId, timeframe])

  const fetchTicker = useCallback(async () => {
    if (!selectedCoin) return
    try {
      const data = await apiFetch(`/api/ticker/${selectedCoin.instId}`)
      updatePrice(selectedCoin.instId, data)
    } catch (e) { console.error('Ticker:', e) }
  }, [selectedCoin?.instId])

  const fetchKronos = useCallback(async () => {
    if (!selectedCoin) return
    try {
      const data = await apiFetch(`/api/kronos/${selectedCoin.instId}?bar=${timeframe}`)
      setKronos(data)
    } catch (e) { console.error('Kronos:', e) }
  }, [selectedCoin?.instId, timeframe])

  const fetchMarketStats = useCallback(async () => {
    try {
      const data = await apiFetch('/api/market-summary')
      setMarketStats(data)
    } catch (e) { console.error('MarketStats:', e) }
  }, [])

  useEffect(() => { fetchCandles() }, [fetchCandles])
  useEffect(() => { const id = setInterval(fetchCandles, 30_000); return () => clearInterval(id) }, [fetchCandles])
  useEffect(() => { fetchTicker(); const id = setInterval(fetchTicker, 3_000); return () => clearInterval(id) }, [fetchTicker])
  useEffect(() => { fetchKronos(); const id = setInterval(fetchKronos, 30_000); return () => clearInterval(id) }, [fetchKronos])
  useEffect(() => { fetchMarketStats(); const id = setInterval(fetchMarketStats, 120_000); return () => clearInterval(id) }, [fetchMarketStats])

  return { refetch: fetchCandles }
}

export async function fetchExtras(instId) {
  try {
    const [fr, oi, ls] = await Promise.all([
      apiFetch(`/api/funding-rate/${instId}`),
      apiFetch(`/api/open-interest/${instId}`),
      apiFetch(`/api/long-short/${instId}`),
    ])
    return { fr, oi, ls }
  } catch { return { fr: null, oi: null, ls: null } }
}

export async function fetchAllTickers() {
  try { return await apiFetch('/api/tickers?instType=SWAP') }
  catch { return [] }
}
