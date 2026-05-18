import { create } from 'zustand'

export const DEFAULT_COINS = [
  { sym: 'BTC',  instId: 'BTC-USDT-SWAP',  color: '#f7931a', bg: 'rgba(247,147,26,0.15)' },
  { sym: 'ETH',  instId: 'ETH-USDT-SWAP',  color: '#627eea', bg: 'rgba(98,126,234,0.15)' },
  { sym: 'SOL',  instId: 'SOL-USDT-SWAP',  color: '#9945ff', bg: 'rgba(153,69,255,0.15)' },
  { sym: 'BNB',  instId: 'BNB-USDT-SWAP',  color: '#f3ba2f', bg: 'rgba(243,186,47,0.15)' },
  { sym: 'XRP',  instId: 'XRP-USDT-SWAP',  color: '#00aae4', bg: 'rgba(0,170,228,0.15)' },
  { sym: 'AVAX', instId: 'AVAX-USDT-SWAP', color: '#e84142', bg: 'rgba(232,65,66,0.15)' },
  { sym: 'DOGE', instId: 'DOGE-USDT-SWAP', color: '#c2a633', bg: 'rgba(194,166,51,0.15)' },
  { sym: 'LINK', instId: 'LINK-USDT-SWAP', color: '#2a5ada', bg: 'rgba(42,90,218,0.15)' },
]

export const TIMEFRAMES = ['1m', '5m', '15m', '1H', '4H', '1D']

export const useStore = create((set) => ({
  activeTab: 'terminal',
  setActiveTab: (tab) => set({ activeTab: tab }),
  selectedIndex: 0,
  selectedCoin: DEFAULT_COINS[0],
  selectCoin: (index) => set({ selectedIndex: index, selectedCoin: DEFAULT_COINS[index], candles: null, indicators: null, summary: null, kronos: null }),
  timeframe: '15m',
  setTimeframe: (tf) => set({ timeframe: tf, candles: null, kronos: null }),
  prices: {},
  updatePrice: (instId, data) => set((s) => ({ prices: { ...s.prices, [instId]: { ...s.prices[instId], ...data } } })),
  orderbook: { asks: [], bids: [] },
  updateOrderbook: (data) => set({ orderbook: data }),
  candles: null,
  indicators: null,
  summary: null,
  setCandles: (candles, indicators, summary) => set({ candles, indicators, summary }),
  kronos: null,
  setKronos: (data) => set({ kronos: data }),
  marketStats: null,
  setMarketStats: (data) => set({ marketStats: data }),
  wsStatus: 'disconnected',
  setWsStatus: (status) => set({ wsStatus: status }),
  aiOpen: false,
  toggleAi: () => set((s) => ({ aiOpen: !s.aiOpen })),
  apiKey: '',
  setApiKey: (key) => set({ apiKey: key }),
  hmTimeframe: '24h',
  setHmTimeframe: (tf) => set({ hmTimeframe: tf }),
  candlesLoading: false,
  setCandlesLoading: (v) => set({ candlesLoading: v }),
}))
