import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import { WS_BASE } from '../utils/format'

export function useWebSocket() {
  const { selectedCoin, updatePrice, updateOrderbook, setWsStatus } = useStore()
  const wsRef = useRef(null)
  const reconnectRef = useRef(null)

  const connect = () => {
    if (!selectedCoin) return
    if (wsRef.current && wsRef.current.readyState !== WebSocket.CLOSED) {
      wsRef.current.close()
    }

    const url = `${WS_BASE}/ws/${selectedCoin.instId}`
    setWsStatus('connecting')

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      setWsStatus('connected')
      if (reconnectRef.current) {
        clearTimeout(reconnectRef.current)
        reconnectRef.current = null
      }
    }

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data)
        if (msg.type === 'ticker') {
          updatePrice(msg.data.symbol, msg.data)
        } else if (msg.type === 'orderbook') {
          updateOrderbook({ asks: msg.data.asks, bids: msg.data.bids })
        }
      } catch {
        // ignore malformed messages
      }
    }

    ws.onclose = () => {
      if (wsRef.current !== ws) return
      setWsStatus('disconnected')
      // Auto-reconnect after 3 seconds
      reconnectRef.current = setTimeout(() => {
        connect()
      }, 3000)
    }

    ws.onerror = () => {
      if (wsRef.current !== ws) return
      setWsStatus('disconnected')
    }
  }

  useEffect(() => {
    connect()
    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
      const ws = wsRef.current
      wsRef.current = null
      if (ws) ws.close()
    }
  }, [selectedCoin?.instId])

  return { reconnect: connect }
}
