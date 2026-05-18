import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { fmtPrice, liqColor } from '../utils/format'

const PAD         = { l: 4, r: 72, t: 14, b: 20 }
const MIN_CANDLES = 10
const MAX_CANDLES = 500
const VOL_H       = 60
const SUB_H       = 80

const IND_META = [
  { key: 'ema7',  label: 'EMA7',  color: '#00cc7a' },
  { key: 'ema25', label: 'EMA25', color: '#ff6b35' },
  { key: 'ema30', label: 'EMA30', color: '#f0a800' },
  { key: 'ema99', label: 'EMA99', color: '#c084fc' },
  { key: 'bb',    label: 'BOLL',  color: '#2b8fff' },
  { key: 'rsi',   label: 'RSI',   color: '#a0b4cc' },
  { key: 'macd',  label: 'MACD',  color: '#a0b4cc' },
]

function fmtTime(ts, tf) {
  if (!ts) return ''
  const d = new Date(ts)
  if (tf === '1D' || tf === '1W' || tf === '1M') return `${d.getMonth()+1}/${d.getDate()}`
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}

function lastDefined(arr) {
  if (!arr) return null
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i]
  return null
}

export default function ChartCanvas() {
  // ── canvas refs ─────────────────────────────────────────────────────────
  const mainRef      = useRef(null)
  const liqRef       = useRef(null)
  const crossRef     = useRef(null)   // topmost: captures mouse, draws crosshair
  const rsiRef       = useRef(null)
  const rsiCrossRef  = useRef(null)
  const macdRef      = useRef(null)
  const macdCrossRef = useRef(null)
  const volRef       = useRef(null)

  // ── wrapper refs ─────────────────────────────────────────────────────────
  const wrapRef      = useRef(null)
  const rsiWrapRef   = useRef(null)
  const macdWrapRef  = useRef(null)
  const volWrapRef   = useRef(null)

  // ── stable state refs ────────────────────────────────────────────────────
  const storeRef = useRef({})
  const zoomRef  = useRef({ count: 100, offset: 0 })
  const dragRef  = useRef(null)
  const hoverRef = useRef(null)
  const indsRef  = useRef({})

  // ── reactive state ────────────────────────────────────────────────────────
  const [inds, setInds] = useState({
    ema7: true, ema25: false, ema30: true, ema99: false,
    bb: true, rsi: true, macd: true,
  })

  const { candles, indicators, timeframe } = useStore()

  useEffect(() => {
    indsRef.current = inds
    if (storeRef.current.candles?.length) draw()
  }, [inds])

  useEffect(() => {
    storeRef.current = { candles, indicators, timeframe }
    if (candles?.length) draw()
  }, [candles, indicators, timeframe])

  // Resize
  useEffect(() => {
    const ro = new ResizeObserver(() => { if (storeRef.current.candles?.length) draw() })
    if (wrapRef.current) ro.observe(wrapRef.current)
    return () => ro.disconnect()
  }, [])

  // Mouse events on crosshair canvas
  useEffect(() => {
    const el = crossRef.current
    if (!el) return
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('mousedown', onMouseDown)
    el.addEventListener('mousemove', onCrossMouseMove)
    el.addEventListener('mouseleave', onMouseLeave)
    window.addEventListener('mousemove', onWindowMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('mousedown', onMouseDown)
      el.removeEventListener('mousemove', onCrossMouseMove)
      el.removeEventListener('mouseleave', onMouseLeave)
      window.removeEventListener('mousemove', onWindowMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  // ── zoom ────────────────────────────────────────────────────────────────
  function onWheel(e) {
    e.preventDefault()
    const { candles } = storeRef.current
    if (!candles?.length || !wrapRef.current) return
    const { count, offset } = zoomRef.current
    const W = wrapRef.current.clientWidth
    const rect = wrapRef.current.getBoundingClientRect()
    const f = Math.max(0, Math.min(1, (e.clientX - rect.left - PAD.l) / (W - PAD.l - PAD.r)))
    const endIdx   = candles.length - offset
    const startIdx = Math.max(0, endIdx - count)
    const anchor   = startIdx + f * (endIdx - startIdx)
    const factor   = e.deltaY > 0 ? 1.15 : 1 / 1.15
    const newCount = Math.round(Math.max(MIN_CANDLES, Math.min(candles.length, MAX_CANDLES, count * factor)))
    const newEnd   = Math.round(anchor + newCount * (1 - f))
    zoomRef.current = {
      count: newCount,
      offset: Math.max(0, Math.min(candles.length - newCount, candles.length - newEnd)),
    }
    draw()
    if (hoverRef.current) refreshCrosshair()
  }

  // ── pan ─────────────────────────────────────────────────────────────────
  function onMouseDown(e) {
    const { candles } = storeRef.current
    if (!candles?.length || !wrapRef.current) return
    const cW = (wrapRef.current.clientWidth - PAD.l - PAD.r) / zoomRef.current.count
    dragRef.current = { startX: e.clientX, startOffset: zoomRef.current.offset, cW }
    crossRef.current.style.cursor = 'grabbing'
  }

  function onWindowMouseMove(e) {
    if (!dragRef.current) return
    const { candles } = storeRef.current
    const { startX, startOffset, cW } = dragRef.current
    const delta = Math.round((e.clientX - startX) / cW)
    zoomRef.current.offset = Math.max(0, Math.min(candles.length - zoomRef.current.count, startOffset - delta))
    draw()
    if (hoverRef.current) refreshCrosshair()
  }

  function onMouseUp() {
    if (!dragRef.current) return
    dragRef.current = null
    if (crossRef.current) crossRef.current.style.cursor = 'crosshair'
  }

  // ── hover ────────────────────────────────────────────────────────────────
  function onCrossMouseMove(e) {
    if (!wrapRef.current) return
    const { candles } = storeRef.current
    if (!candles?.length) return
    const rect = wrapRef.current.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const { count, offset } = zoomRef.current
    const endIdx   = candles.length - offset
    const startIdx = Math.max(0, endIdx - count)
    const vis      = candles.slice(startIdx, endIdx)
    const W  = wrapRef.current.clientWidth
    const cW = (W - PAD.l - PAD.r) / vis.length
    const i  = Math.max(0, Math.min(vis.length - 1, Math.floor((mx - PAD.l) / cW)))
    hoverRef.current = { i, cx: PAD.l + i * cW + cW / 2, my, startIdx, endIdx, vis, cW, W }
    refreshCrosshair()
  }

  function onMouseLeave() {
    hoverRef.current = null
    clearCrosshair()
  }

  function refreshCrosshair() {
    hoverRef.current ? drawCrosshair(hoverRef.current) : clearCrosshair()
  }

  function clearCrosshair() {
    for (const ref of [crossRef, rsiCrossRef, macdCrossRef]) {
      const el = ref.current
      if (el) el.getContext('2d').clearRect(0, 0, el.width, el.height)
    }
  }

  // ── crosshair ────────────────────────────────────────────────────────────
  function drawCrosshair({ i, cx, my, startIdx, endIdx, vis, cW, W }) {
    const wrap = wrapRef.current
    const el   = crossRef.current
    if (!wrap || !el) return

    const H       = wrap.clientHeight
    const ctx     = el.getContext('2d')
    const { candles, indicators, timeframe } = storeRef.current
    const inds    = indsRef.current
    const candle  = vis[i]
    const absI    = startIdx + i

    ctx.clearRect(0, 0, el.width, el.height)
    if (!candle) return

    const highs = vis.map(c => c.high)
    const lows  = vis.map(c => c.low)
    const pMin  = Math.min(...lows)  * 0.9997
    const pMax  = Math.max(...highs) * 1.0003
    const sY    = p => PAD.t + (pMax - p) / (pMax - pMin) * (H - PAD.t - PAD.b)

    // Crosshair lines
    ctx.strokeStyle = 'rgba(160,180,210,0.28)'
    ctx.lineWidth   = 1
    ctx.setLineDash([3, 4])
    ctx.beginPath(); ctx.moveTo(cx, PAD.t); ctx.lineTo(cx, H - PAD.b); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(PAD.l, my); ctx.lineTo(W - PAD.r, my); ctx.stroke()
    ctx.setLineDash([])

    // Price tag on right axis
    const hoverPrice = pMax - (my - PAD.t) / (H - PAD.t - PAD.b) * (pMax - pMin)
    ctx.font = '9px JetBrains Mono'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#1a2535'
    ctx.fillRect(W - PAD.r + 1, my - 8, PAD.r - 2, 16)
    ctx.strokeStyle = 'rgba(160,180,210,0.45)'
    ctx.lineWidth = 0.5
    ctx.strokeRect(W - PAD.r + 1, my - 8, PAD.r - 2, 16)
    ctx.fillStyle = '#d0d8e8'
    ctx.fillText(fmtPrice(hoverPrice), W - PAD.r + 4, my + 3)

    // Time tag on bottom axis
    const timeLabel = fmtTime(candle.ts, timeframe)
    if (timeLabel) {
      const tw = ctx.measureText(timeLabel).width
      const tx = Math.max(tw / 2 + PAD.l + 4, Math.min(W - PAD.r - tw / 2 - 4, cx))
      ctx.fillStyle = '#1a2535'
      ctx.fillRect(tx - tw / 2 - 4, H - PAD.b + 1, tw + 8, 14)
      ctx.strokeStyle = 'rgba(160,180,210,0.45)'
      ctx.lineWidth = 0.5
      ctx.strokeRect(tx - tw / 2 - 4, H - PAD.b + 1, tw + 8, 14)
      ctx.fillStyle = '#d0d8e8'
      ctx.textAlign = 'center'
      ctx.fillText(timeLabel, tx, H - PAD.b + 10)
      ctx.textAlign = 'left'
    }

    // ── OHLCV + indicator legend (top-left) ──────────────────────────────
    ctx.font = '10px JetBrains Mono'
    let lx = 8
    const ly = 13
    const isUp = candle.close >= candle.open
    const bodyCol = isUp ? '#00cc7a' : '#ff3355'

    ;[
      ['O', fmtPrice(candle.open),  bodyCol],
      ['H', fmtPrice(candle.high),  '#b4bfcc'],
      ['L', fmtPrice(candle.low),   '#b4bfcc'],
      ['C', fmtPrice(candle.close), bodyCol],
    ].forEach(([k, v, c]) => {
      ctx.fillStyle = '#4a5a70'
      ctx.fillText(`${k}:`, lx, ly)
      lx += ctx.measureText(`${k}:`).width + 2
      ctx.fillStyle = c
      const seg = `${v}  `
      ctx.fillText(seg, lx, ly)
      lx += ctx.measureText(seg).width
    })

    // EMA values at hovered candle
    const indData = indicators || {}
    ;[
      ['ema7',  '#00cc7a', 'EMA7'],
      ['ema25', '#ff6b35', 'EMA25'],
      ['ema30', '#f0a800', 'EMA30'],
      ['ema99', '#c084fc', 'EMA99'],
    ].forEach(([key, color, label]) => {
      if (!inds[key] || !indData[key]?.[absI]) return
      const seg = `${label}:${fmtPrice(indData[key][absI])}  `
      ctx.fillStyle = color
      ctx.fillText(seg, lx, ly)
      lx += ctx.measureText(seg).width
    })

    // ── Vertical crosshair line on RSI panel ──────────────────────────────
    if (inds.rsi && rsiCrossRef.current && rsiWrapRef.current) {
      const el2 = rsiCrossRef.current
      const rc  = el2.getContext('2d')
      rc.clearRect(0, 0, el2.width, el2.height)
      const RH = el2.height

      rc.strokeStyle = 'rgba(160,180,210,0.28)'
      rc.lineWidth   = 1
      rc.setLineDash([3, 4])
      rc.beginPath(); rc.moveTo(cx, 0); rc.lineTo(cx, RH); rc.stroke()
      rc.setLineDash([])

      // RSI value on right axis
      const rsiArr = indData.rsi14
      const rsiVal = rsiArr?.[absI]
      if (rsiVal != null) {
        const sR = v => 4 + (100 - v) / 100 * (RH - 8)
        const ry = sR(rsiVal)
        const rColor = rsiVal >= 70 ? '#ff3355' : rsiVal <= 30 ? '#00cc7a' : '#a0b4cc'
        rc.fillStyle = '#1a2535'
        rc.fillRect(W - PAD.r + 1, ry - 7, PAD.r - 2, 14)
        rc.fillStyle = rColor
        rc.font = '9px JetBrains Mono'
        rc.textAlign = 'left'
        rc.fillText(rsiVal.toFixed(1), W - PAD.r + 4, ry + 3)
      }
    }

    // ── Vertical crosshair line on MACD panel ─────────────────────────────
    if (inds.macd && macdCrossRef.current) {
      const el3 = macdCrossRef.current
      const mc2 = el3.getContext('2d')
      mc2.clearRect(0, 0, el3.width, el3.height)
      mc2.strokeStyle = 'rgba(160,180,210,0.28)'
      mc2.lineWidth   = 1
      mc2.setLineDash([3, 4])
      mc2.beginPath(); mc2.moveTo(cx, 0); mc2.lineTo(cx, el3.height); mc2.stroke()
      mc2.setLineDash([])
    }
  }

  // ── main draw ────────────────────────────────────────────────────────────
  function draw() {
    const wrap    = wrapRef.current
    const volWrap = volWrapRef.current
    if (!wrap || !volWrap) return
    const { candles, indicators, timeframe } = storeRef.current
    if (!candles?.length) return
    const inds = indsRef.current

    const W  = wrap.clientWidth
    const H  = wrap.clientHeight
    const VH = volWrap.clientHeight

    // Size canvases
    for (const [ref, w, h] of [[mainRef,W,H],[liqRef,W,H],[crossRef,W,H],[volRef,W,VH]]) {
      if (ref.current) { ref.current.width = w; ref.current.height = h }
    }
    if (inds.rsi && rsiWrapRef.current) {
      const RH = rsiWrapRef.current.clientHeight
      for (const ref of [rsiRef, rsiCrossRef]) {
        if (ref.current) { ref.current.width = W; ref.current.height = RH }
      }
    }
    if (inds.macd && macdWrapRef.current) {
      const MH = macdWrapRef.current.clientHeight
      for (const ref of [macdRef, macdCrossRef]) {
        if (ref.current) { ref.current.width = W; ref.current.height = MH }
      }
    }

    const mc = mainRef.current?.getContext('2d')
    const lc = liqRef.current?.getContext('2d')
    const vc = volRef.current?.getContext('2d')
    if (!mc || !lc || !vc) return

    // Visible slice
    const { count, offset } = zoomRef.current
    const endIdx   = candles.length - offset
    const startIdx = Math.max(0, endIdx - count)
    const vis      = candles.slice(startIdx, endIdx)
    if (!vis.length) return

    const indData = indicators || {}
    const cW   = (W - PAD.l - PAD.r) / vis.length
    const cBw  = Math.max(1.5, cW * 0.65)
    const highs = vis.map(c => c.high)
    const lows  = vis.map(c => c.low)
    const vols  = vis.map(c => c.vol)
    const pMin  = Math.min(...lows)  * 0.9997
    const pMax  = Math.max(...highs) * 1.0003
    const vMax  = Math.max(...vols)
    const sY = p => PAD.t + (pMax - p) / (pMax - pMin) * (H - PAD.t - PAD.b)
    const sV = v => (VH - 14) * (1 - v / vMax)

    // ── Background ──────────────────────────────────────────────────────────
    mc.fillStyle = '#07090d'
    mc.fillRect(0, 0, W, H)

    // ── Grid + Y-axis labels ─────────────────────────────────────────────────
    mc.font = '9px JetBrains Mono'
    mc.textAlign = 'left'
    for (let i = 0; i <= 6; i++) {
      const y = PAD.t + i * (H - PAD.t - PAD.b) / 6
      const p = pMax - i * (pMax - pMin) / 6
      mc.strokeStyle = 'rgba(255,255,255,0.03)'
      mc.lineWidth = 1
      mc.beginPath(); mc.moveTo(PAD.l, y); mc.lineTo(W - PAD.r, y); mc.stroke()
      mc.fillStyle = '#3a4a60'
      mc.fillText(fmtPrice(p), W - PAD.r + 4, y + 3)
    }

    // ── Time axis labels (inside bottom PAD) ─────────────────────────────────
    const labelStep = Math.max(1, Math.ceil(70 / cW))
    mc.fillStyle = '#3a4a60'
    mc.font = '9px JetBrains Mono'
    mc.textAlign = 'center'
    vis.forEach((c, i) => {
      if (i % labelStep !== 0) return
      const label = fmtTime(c.ts, timeframe)
      if (label) mc.fillText(label, PAD.l + i * cW + cW / 2, H - 4)
    })
    mc.textAlign = 'left'

    // ── Liquidation heatmap ──────────────────────────────────────────────────
    lc.clearRect(0, 0, W, H)
    const spread = pMax - pMin
    const BANDS  = 48
    for (let b = 0; b < BANDS; b++) {
      const price = pMin + spread * (b / BANDS)
      let intensity = 0
      vis.forEach(cd => {
        const dH = Math.abs(cd.high  - price)
        const dL = Math.abs(cd.low   - price)
        const dO = Math.abs(cd.open  - price)
        const dC = Math.abs(cd.close - price)
        if (dH < spread * 0.018) intensity += 2.2 - (dH / spread / 0.018)
        if (dL < spread * 0.018) intensity += 2.2 - (dL / spread / 0.018)
        if (dO < spread * 0.01)  intensity += 0.7
        if (dC < spread * 0.01)  intensity += 0.7
      })
      const norm = Math.min(1, intensity / 38)
      if (norm < 0.05) continue
      const y     = sY(price)
      const bW    = (W - PAD.l - PAD.r) * 0.62
      const x     = W - PAD.r - bW
      const cellH = Math.max(3, H / BANDS * 1.4)
      const col   = liqColor(norm)
      const alpha = 0.1 + norm * 0.38
      const grad  = lc.createLinearGradient(x, y, x + bW, y)
      grad.addColorStop(0,    col.replace('rgb', 'rgba').replace(')', `,0)`))
      grad.addColorStop(0.2,  col.replace('rgb', 'rgba').replace(')', `,${alpha})`))
      grad.addColorStop(0.85, col.replace('rgb', 'rgba').replace(')', `,${alpha * 0.85})`))
      grad.addColorStop(1,    col.replace('rgb', 'rgba').replace(')', `,0)`))
      lc.fillStyle = grad
      lc.fillRect(x, y - cellH / 2, bW, cellH)
    }

    // ── Line helper ──────────────────────────────────────────────────────────
    const drawLine = (arr, color, width, dashed) => {
      if (!arr?.length) return
      const slice = arr.slice(startIdx, endIdx)
      mc.strokeStyle = color
      mc.lineWidth   = width
      if (dashed) mc.setLineDash([3, 5])
      mc.beginPath()
      let started = false
      slice.forEach((v, i) => {
        if (v == null) return
        const x = PAD.l + i * cW + cW / 2
        if (!started) { mc.moveTo(x, sY(v)); started = true } else mc.lineTo(x, sY(v))
      })
      mc.stroke()
      if (dashed) mc.setLineDash([])
    }

    // ── EMAs ────────────────────────────────────────────────────────────────
    if (inds.ema7)  drawLine(indData.ema7,  '#00cc7a', 1.2, false)
    if (inds.ema25) drawLine(indData.ema25, '#ff6b35', 1.0, false)
    if (inds.ema30) drawLine(indData.ema30, '#f0a800', 1.0, false)
    if (inds.ema99) drawLine(indData.ema99, '#c084fc', 0.8, false)

    // ── Bollinger Bands ──────────────────────────────────────────────────────
    if (inds.bb) {
      drawLine(indData.bb_upper,  'rgba(43,143,255,0.4)',  1.0, true)
      drawLine(indData.bb_middle, 'rgba(43,143,255,0.2)',  0.8, true)
      drawLine(indData.bb_lower,  'rgba(43,143,255,0.4)',  1.0, true)
    }

    // ── Candles ──────────────────────────────────────────────────────────────
    vis.forEach((c, i) => {
      const x    = PAD.l + i * cW + cW / 2
      const isUp = c.close >= c.open
      const col  = isUp ? '#00cc7a' : '#ff3355'
      mc.strokeStyle = col
      mc.lineWidth   = 1
      mc.beginPath(); mc.moveTo(x, sY(c.high)); mc.lineTo(x, sY(c.low)); mc.stroke()
      const top = Math.min(sY(c.open), sY(c.close))
      const h   = Math.max(1, Math.abs(sY(c.open) - sY(c.close)))
      mc.fillStyle = col
      mc.fillRect(x - cBw / 2, top, cBw, h)
    })

    // ── Last price line (only at live edge) ──────────────────────────────────
    if (offset === 0) {
      const lc2 = candles[candles.length - 1]
      const ly  = sY(lc2.close)
      mc.strokeStyle = 'rgba(0,204,122,0.45)'
      mc.lineWidth   = 1
      mc.setLineDash([4, 5])
      mc.beginPath(); mc.moveTo(PAD.l, ly); mc.lineTo(W - PAD.r, ly); mc.stroke()
      mc.setLineDash([])
      mc.fillStyle = '#00cc7a'
      mc.font = 'bold 9px JetBrains Mono'
      mc.fillText(fmtPrice(lc2.close), W - PAD.r + 4, ly + 3)
    }

    // ── Volume bars + MAs ────────────────────────────────────────────────────
    vc.clearRect(0, 0, W, VH)
    vc.fillStyle = '#07090d'
    vc.fillRect(0, 0, W, VH)
    vis.forEach((c, i) => {
      const x  = PAD.l + i * cW
      const bH = Math.max(1, (VH - 14) * (c.vol / vMax))
      vc.fillStyle = c.close >= c.open ? 'rgba(0,204,122,0.42)' : 'rgba(255,51,85,0.42)'
      vc.fillRect(x, VH - 14 - bH, Math.max(1, cBw), bH)
    })
    ;[[indData.mavol5, '#00cc7a', 1.0], [indData.mavol10, '#f0a800', 1.0]].forEach(([arr, col, lw]) => {
      if (!arr?.length) return
      const slice = arr.slice(startIdx, endIdx)
      vc.strokeStyle = col; vc.lineWidth = lw
      vc.beginPath()
      let s = false
      slice.forEach((v, i) => {
        if (!v) return
        const x = PAD.l + i * cW + cW / 2
        const y = sV(v)
        if (!s) { vc.moveTo(x, y); s = true } else vc.lineTo(x, y)
      })
      vc.stroke()
    })
    vc.fillStyle = '#3a4a60'; vc.font = '9px JetBrains Mono'; vc.textAlign = 'left'
    vc.fillText('VOL', 6, 12)

    // ── RSI panel ────────────────────────────────────────────────────────────
    if (inds.rsi && rsiRef.current) {
      const rc = rsiRef.current.getContext('2d')
      const RH = rsiRef.current.height
      rc.fillStyle = '#07090d'
      rc.fillRect(0, 0, W, RH)

      const sR = v => 4 + (100 - v) / 100 * (RH - 8)

      // Reference lines
      ;[[70, 'rgba(255,51,85,0.2)'], [50, 'rgba(255,255,255,0.04)'], [30, 'rgba(0,204,122,0.2)']].forEach(([v, col]) => {
        const y = sR(v)
        rc.strokeStyle = col; rc.lineWidth = 1; rc.setLineDash([3, 5])
        rc.beginPath(); rc.moveTo(PAD.l, y); rc.lineTo(W - PAD.r, y); rc.stroke()
        rc.setLineDash([])
        rc.fillStyle = '#3a4a60'; rc.font = '8px JetBrains Mono'; rc.textAlign = 'left'
        rc.fillText(String(v), W - PAD.r + 4, y + 3)
      })

      // RSI line with color gradient (overbought/oversold/neutral)
      const rsiArr = indData.rsi14
      if (rsiArr?.length) {
        const slice = rsiArr.slice(startIdx, endIdx)
        rc.strokeStyle = '#a0b4cc'; rc.lineWidth = 1.2
        rc.beginPath()
        let s = false
        slice.forEach((v, i) => {
          if (v == null) return
          const x = PAD.l + i * cW + cW / 2
          if (!s) { rc.moveTo(x, sR(v)); s = true } else rc.lineTo(x, sR(v))
        })
        rc.stroke()

        // Current RSI tag on right axis
        const cur = lastDefined(slice)
        if (cur != null) {
          const ry = sR(cur)
          const rColor = cur >= 70 ? '#ff3355' : cur <= 30 ? '#00cc7a' : '#a0b4cc'
          rc.fillStyle = rColor
          rc.font = 'bold 9px JetBrains Mono'
          rc.fillText(cur.toFixed(1), W - PAD.r + 4, ry + 3)
        }
      }

      rc.strokeStyle = 'rgba(255,255,255,0.06)'; rc.lineWidth = 1
      rc.beginPath(); rc.moveTo(0, 0); rc.lineTo(W, 0); rc.stroke()
      rc.fillStyle = '#3a4a60'; rc.font = '9px JetBrains Mono'; rc.textAlign = 'left'
      rc.fillText('RSI(14)', 6, 12)
    }

    // ── MACD panel ────────────────────────────────────────────────────────────
    if (inds.macd && macdRef.current) {
      const mc2 = macdRef.current.getContext('2d')
      const MH  = macdRef.current.height
      mc2.fillStyle = '#07090d'
      mc2.fillRect(0, 0, W, MH)

      const macdSlice   = (indData.macd_line   || []).slice(startIdx, endIdx)
      const signalSlice = (indData.macd_signal  || []).slice(startIdx, endIdx)
      const histSlice   = (indData.macd_hist    || []).slice(startIdx, endIdx)

      const allVals = [...macdSlice, ...signalSlice, ...histSlice].filter(v => v != null)
      if (allVals.length) {
        const mMin  = Math.min(...allVals)
        const mMax  = Math.max(...allVals)
        const range = Math.abs(mMax - mMin) || 0.0001
        const pad2  = range * 0.15
        const sM = v => 4 + (mMax + pad2 - v) / (range + 2 * pad2) * (MH - 8)

        // Zero line
        const zy = sM(0)
        mc2.strokeStyle = 'rgba(255,255,255,0.1)'; mc2.lineWidth = 1
        mc2.beginPath(); mc2.moveTo(PAD.l, zy); mc2.lineTo(W - PAD.r, zy); mc2.stroke()

        // Histogram
        histSlice.forEach((v, i) => {
          if (v == null) return
          const x  = PAD.l + i * cW
          const y1 = zy
          const y2 = sM(v)
          mc2.fillStyle = v >= 0 ? 'rgba(0,204,122,0.5)' : 'rgba(255,51,85,0.5)'
          mc2.fillRect(x, Math.min(y1, y2), Math.max(1, cBw), Math.abs(y2 - y1))
        })

        // MACD line
        mc2.strokeStyle = '#2b8fff'; mc2.lineWidth = 1.2
        mc2.beginPath()
        let s1 = false
        macdSlice.forEach((v, i) => {
          if (v == null) return
          const x = PAD.l + i * cW + cW / 2
          if (!s1) { mc2.moveTo(x, sM(v)); s1 = true } else mc2.lineTo(x, sM(v))
        })
        mc2.stroke()

        // Signal line
        mc2.strokeStyle = '#f0a800'; mc2.lineWidth = 1.0
        mc2.beginPath()
        let s2 = false
        signalSlice.forEach((v, i) => {
          if (v == null) return
          const x = PAD.l + i * cW + cW / 2
          if (!s2) { mc2.moveTo(x, sM(v)); s2 = true } else mc2.lineTo(x, sM(v))
        })
        mc2.stroke()

        // Value readout top-left
        mc2.font = '9px JetBrains Mono'; mc2.textAlign = 'left'
        let mx2 = 6
        const lM = lastDefined(macdSlice)
        const lS = lastDefined(signalSlice)
        const lH = lastDefined(histSlice)
        if (lM != null) {
          mc2.fillStyle = '#2b8fff'
          const t = `MACD:${lM.toFixed(4)}  `
          mc2.fillText(t, mx2, 12); mx2 += mc2.measureText(t).width
        }
        if (lS != null) {
          mc2.fillStyle = '#f0a800'
          const t = `SIG:${lS.toFixed(4)}  `
          mc2.fillText(t, mx2, 12); mx2 += mc2.measureText(t).width
        }
        if (lH != null) {
          mc2.fillStyle = lH >= 0 ? '#00cc7a' : '#ff3355'
          mc2.fillText(`HIST:${lH.toFixed(4)}`, mx2, 12)
        }
      }

      mc2.strokeStyle = 'rgba(255,255,255,0.06)'; mc2.lineWidth = 1
      mc2.beginPath(); mc2.moveTo(0, 0); mc2.lineTo(W, 0); mc2.stroke()
    }

    // Refresh crosshair if still hovering
    if (hoverRef.current) refreshCrosshair()
  }

  // ── render ───────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>

      {/* Indicator toolbar */}
      <div style={{
        display: 'flex', gap: 4, padding: '4px 8px', flexShrink: 0,
        background: '#07090d', borderBottom: '1px solid rgba(255,255,255,0.06)',
        flexWrap: 'wrap',
      }}>
        {IND_META.map(({ key, label, color }) => (
          <button
            key={key}
            onClick={() => setInds(s => ({ ...s, [key]: !s[key] }))}
            style={{
              background: inds[key] ? `${color}18` : 'transparent',
              border: `1px solid ${inds[key] ? color : 'rgba(255,255,255,0.1)'}`,
              color: inds[key] ? color : '#4a5a70',
              borderRadius: 3, padding: '2px 7px', fontSize: 10,
              cursor: 'pointer', fontFamily: 'JetBrains Mono, monospace',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main price chart */}
      <div ref={wrapRef} style={{ flex: 1, position: 'relative', background: '#07090d', overflow: 'hidden', minHeight: 180 }}>
        <canvas ref={mainRef}  style={{ position: 'absolute', top: 0, left: 0 }} />
        <canvas ref={liqRef}   style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }} />
        <canvas ref={crossRef} style={{ position: 'absolute', top: 0, left: 0, cursor: 'crosshair' }} />
      </div>

      {/* RSI panel */}
      {inds.rsi && (
        <div ref={rsiWrapRef} style={{ height: SUB_H, position: 'relative', background: '#07090d', flexShrink: 0 }}>
          <canvas ref={rsiRef}      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
          <canvas ref={rsiCrossRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
        </div>
      )}

      {/* MACD panel */}
      {inds.macd && (
        <div ref={macdWrapRef} style={{ height: SUB_H, position: 'relative', background: '#07090d', flexShrink: 0 }}>
          <canvas ref={macdRef}      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
          <canvas ref={macdCrossRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
        </div>
      )}

      {/* Volume strip */}
      <div ref={volWrapRef} style={{
        height: VOL_H, background: '#07090d', flexShrink: 0, position: 'relative',
        borderTop: '1px solid rgba(255,255,255,0.06)',
      }}>
        <canvas ref={volRef} style={{ width: '100%', height: '100%' }} />
      </div>
    </div>
  )
}
