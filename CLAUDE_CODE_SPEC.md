# NeoQuant — Claude Code Project Specification
# Full technical reference for AI-assisted development

## Project Overview
NeoQuant is a personal crypto trading terminal built for OKX perpetual swap trading.
It provides live candlestick charts, liquidation heatmap overlay, technical indicators,
Kronos AI price forecasting, and a Claude-powered scalping advisor.

Stack: React 18 + Vite (frontend) · Python FastAPI (proxy/backend) · Zustand (state) · Canvas API (charts)
Target: Hetzner CX22 VPS (~$4/mo), accessible from any device including mobile.

---

## Directory Structure

```
neoquant/
├── frontend/
│   ├── index.html
│   ├── package.json              # react@18, react-dom@18, zustand@4, vite@5
│   ├── vite.config.js            # dev proxy: /api → :8000, /ws → ws://:8000
│   └── src/
│       ├── main.jsx              # ReactDOM.createRoot entry
│       ├── App.jsx               # Root: Header + tab routing + TickerBar
│       ├── store/
│       │   └── useStore.js       # Zustand global state (see State section)
│       ├── hooks/
│       │   ├── useOKX.js         # REST data fetching (candles, ticker, kronos, market-summary)
│       │   └── useWebSocket.js   # WS relay connection, auto-reconnect
│       ├── utils/
│       │   └── format.js         # fmtPrice, fmtPct, fmtVol, pctColor, rsiColor, liqColor
│       ├── styles/
│       │   └── global.css        # CSS variables, resets, scrollbar styles
│       └── components/
│           ├── Watchlist.jsx     # Left sidebar: coin list + live market stats
│           ├── ChartCanvas.jsx   # Canvas: candles + liq heatmap + EMA + BB + volume
│           ├── RightPanel.jsx    # AI Advisor (Claude) + Kronos Forecast (slide in/out)
│           └── Panels.jsx        # Header, ChartHeader, IndicatorStrip, OrderBook,
│                                 # TickerBar, HeatmapPage, ScreenerPage
├── proxy/
│   ├── main.py                   # FastAPI app — all routes + WS relay + CORS
│   ├── okx.py                    # OKX public API client (httpx async)
│   ├── indicators.py             # EMA, RSI, MACD, BB computed server-side
│   ├── requirements.txt          # fastapi, uvicorn, httpx, websockets, python-dotenv
│   └── .env.example              # ALLOWED_ORIGINS, ANTHROPIC_API_KEY (optional)
└── deploy/
    ├── setup.sh                  # One-command Hetzner Ubuntu 22.04 setup
    ├── update.sh                 # Redeploy after code changes
    ├── nginx.conf                # Serves /var/www/neoquant + proxies /api and /ws
    └── neoquant.service          # systemd: auto-start + auto-restart
```

---

## CSS Design Tokens (global.css)

```
--bg:        #07090d   (main background)
--bg2:       #0c1018   (sidebar, header)
--bg3:       #111720   (cards, inputs)
--bg4:       #182030   (active states)
--border:    rgba(255,255,255,0.06)
--border2:   rgba(255,255,255,0.10)
--border3:   rgba(255,255,255,0.16)
--text:      #dce4f0
--text2:     #6b7d96
--text3:     #3a4a60
--green:     #00cc7a
--red:       #ff3355
--blue:      #2b8fff
--amber:     #f0a800
--purple:    #8b5cf6
--font-mono: 'JetBrains Mono', monospace
--font-syne: 'Syne', sans-serif
```

---

## Zustand Store (useStore.js)

State shape:
```js
{
  // Navigation
  activeTab: 'terminal' | 'heatmap' | 'screener'

  // Coin selection
  selectedIndex: number            // index into DEFAULT_COINS array
  selectedCoin: { sym, instId, color, bg }

  // Timeframe
  timeframe: '1m' | '5m' | '15m' | '1H' | '4H' | '1D'

  // Live prices (WebSocket updates these)
  prices: { [instId]: { price, change_24h, high_24h, low_24h, vol_24h, bid, ask } }

  // Order book (WebSocket)
  orderbook: { asks: [[price, size]], bids: [[price, size]] }

  // Candles + indicators (REST, refreshed every 30s)
  candles: [{ ts, open, high, low, close, vol }] | null
  indicators: { ema7[], ema30[], rsi14[], macd_line[], macd_signal[], macd_hist[], bb_upper[], bb_middle[], bb_lower[], mavol5[], mavol10[] } | null
  summary: { ema7, ema30, rsi, rsi_signal, macd, macd_signal, bb_position, vol, ... } | null

  // Kronos forecast (REST, refreshed every 30s with candles)
  kronos: { pred_change_pct, direction, bull_prob, bear_prob, target_price, confidence, forecast_4[], model } | null

  // Global market stats (REST, refreshed every 2min)
  marketStats: { btc_price, btc_change_24h, eth_price, btc_dominance, total_market_cap, total_volume_24h, fear_greed_value, fear_greed_label } | null

  // WebSocket
  wsStatus: 'connecting' | 'connected' | 'disconnected'

  // AI panel
  aiOpen: boolean
  apiKey: string     // Anthropic API key, also stored in localStorage('nq_api_key')

  // UI
  hmTimeframe: '1h' | '4h' | '24h' | '7d'
  candlesLoading: boolean
}
```

DEFAULT_COINS array (8 entries):
BTC-USDT-SWAP, ETH-USDT-SWAP, SOL-USDT-SWAP, BNB-USDT-SWAP,
XRP-USDT-SWAP, AVAX-USDT-SWAP, DOGE-USDT-SWAP, LINK-USDT-SWAP

---

## FastAPI Proxy Endpoints (proxy/main.py)

Base URL (dev): http://localhost:8000
Base URL (prod): same origin via Nginx reverse proxy

### REST Endpoints

GET  /health
  → { status, exchange, version }

GET  /api/ticker/{instId}
  → { symbol, price, change_24h, change_24h_abs, high_24h, low_24h, vol_24h, bid, ask, ts }
  instId example: BTC-USDT-SWAP

GET  /api/tickers?instType=SWAP
  → [{ symbol, price, change_24h, high_24h, low_24h, vol_24h }]
  Sorted by vol_24h descending. Used by watchlist refresh.

GET  /api/candles/{instId}?bar=15m&limit=200
  → { candles: [{ ts, open, high, low, close, vol, vol_ccy }],
      indicators: { ema7[], ema30[], ema25[], ema99[], rsi14[], macd_line[], macd_signal[], macd_hist[], bb_upper[], bb_middle[], bb_lower[], mavol5[], mavol10[] },
      summary: { ema7, ema25, ema30, ema99, rsi, rsi_signal, macd, macd_signal, macd_hist, bb_upper, bb_middle, bb_lower, bb_position, vol, mavol5, mavol10 } }
  OKX bar values: 1m 3m 5m 15m 30m 1H 2H 4H 6H 12H 1D
  Candles sorted oldest→newest. Indicators same-index as candles.

GET  /api/orderbook/{instId}?sz=20
  → { symbol, asks: [[price, size]], bids: [[price, size]], ts }

GET  /api/funding-rate/{instId}
  → { symbol, funding_rate, next_funding_rate, funding_time, next_funding_time }

GET  /api/open-interest/{instId}
  → { symbol, oi, oi_ccy, ts }

GET  /api/long-short/{instId}?period=5m
  → { symbol, long_ratio, short_ratio, raw_ratio, ts }

GET  /api/kronos/{instId}?bar=15m
  → { symbol, bar, pred_change_pct, direction, bull_prob, bear_prob, target_price, confidence, forecast_4: [{dir}], model }
  Currently returns simulation. Replace with real Kronos inference (see Kronos section).

GET  /api/market-summary
  → { btc_price, btc_change_24h, eth_price, eth_change_24h, btc_dominance, total_market_cap, total_volume_24h, fear_greed_value, fear_greed_label }
  Sources: OKX (prices) + CoinGecko /global (dom, mcap) + alternative.me/fng (fear&greed)
  Cached 120 seconds.

POST /api/ai/chat
  Body: { message: string, api_key: string, context: { symbol, price, change_24h, timeframe, ema7, ema30, rsi, rsi_signal, macd, macd_signal, bb_position } }
  → { text: string, signal: 'LONG' | 'SHORT' | 'WAIT', usage: {} }
  Proxies to Anthropic api.anthropic.com/v1/messages (avoids browser CORS).
  Returns 401 if key invalid, 429 if rate limited.

### WebSocket

WS /ws/{instId}
  Relays OKX public WebSocket (wss://ws.okx.com:8443/ws/v5/public).
  Subscribes to: tickers, books5, trades channels.
  Sends JSON messages: { type: 'ticker'|'orderbook'|'trade', data: {...} }
  Auto-reconnects on OKX side. Browser reconnects every 3s on close.

---

## OKX API Client (okx.py)

Base URL: https://www.okx.com
No API key needed for all market data endpoints.
All methods are async using httpx.AsyncClient.

Methods:
  get_ticker(inst_id)                 → dict
  get_all_tickers(inst_type)          → list, sorted by vol desc
  get_candles(inst_id, bar, limit)    → list of dicts, sorted oldest→newest
  get_orderbook(inst_id, sz)          → dict
  get_funding_rate(inst_id)           → dict
  get_open_interest(inst_id)          → dict
  get_long_short_ratio(inst_id, period) → dict

OKX instId format:
  Spot:        BTC-USDT
  Perp swap:   BTC-USDT-SWAP  ← what we use
  Futures:     BTC-USDT-240329

---

## Indicators (indicators.py)

All functions take list of floats, return list of floats (same length).
None values used for warmup periods.

ema(values, period)                    → list
sma(values, period)                    → list (None for first period-1 items)
rsi(closes, period=14)                 → list (None for first period items)
macd(closes, fast=12, slow=26, signal=9) → (macd_line, signal_line, histogram)
bollinger_bands(closes, period=20, std_dev=2.0) → (upper, middle, lower)
volume_moving_avg(volumes, period)     → list

compute_indicators(candles_list) → { candles, indicators, summary }
  The main function used by the /api/candles route.

---

## ChartCanvas (ChartCanvas.jsx)

Renders 3 stacked canvases:
1. mainC  — background, grid, EMA7 (green), EMA30 (amber), BB dashed bands (blue), candlesticks, last-price dashed line + label
2. liqC   — liquidation heatmap overlay (position:absolute, pointerEvents:none)
3. volC   — volume bars + MAVOL5 (green line) + MAVOL10 (amber line), 68px tall

Liquidation heatmap algorithm:
  - Divides price range into 48 horizontal bands
  - For each band: accumulates intensity from nearby candle highs/lows/opens/closes
  - Color scale: blue (low) → cyan → green → yellow → white (extreme)
  - Rendered as horizontal gradient rectangles covering right 62% of chart width
  - Mirrors the OKX built-in liquidation heatmap appearance

Canvas padding: { l:4, r:72, t:12, b:22 }
Renders last 100 candles from the candles array.
Uses ResizeObserver to re-render on container size change.

---

## RightPanel (RightPanel.jsx)

Sliding panel on the right side of the terminal, width 284px when open.
Toggle button: purple brain icon, position:absolute, right:8 (closed) or right:292 (open).
Contains two sections stacked vertically:

### AI Advisor (top section)
Height: 220px message area + fixed input bar
Messages array: [{ role: 'user'|'assistant'|'system', text: string, signal?: string }]
signal values: 'LONG' | 'SHORT' | 'WAIT' (renders colored pill below message text)
Calls POST /api/ai/chat — NOT api.anthropic.com directly (CORS blocked in browser).
API key stored in localStorage('nq_api_key') and Zustand apiKey state.
⚙ Key button in header triggers prompt() to set key.

### Kronos Forecast (bottom section, below AI)
Fetched from GET /api/kronos/{instId}?bar={timeframe} every 30s.
Displays:
  - Predicted % change for next candle (large colored number)
  - Direction label (Bullish/Bearish candle expected)
  - Confidence bar (bull_prob width, colored green/red)
  - 2x2 grid: Bull Prob, Bear Prob, Target Price, Confidence %
  - 4-candle outlook: 4 boxes showing ▲ (bull) or ▼ (bear)
  - Model badge (shows 'kronos-simulation' until real model installed)

---

## Watchlist (Watchlist.jsx)

Left sidebar, 210px wide.
Coin rows: avatar circle (coin color), symbol (Syne font), price, 24h % change.
Clicking a row calls selectCoin(index) which resets candles/kronos state.
Active row has bg:#182030, border rgba(255,255,255,0.14).
Refreshes all prices via GET /api/tickers every 5s.

Market Stats section (bottom of watchlist):
  All values fetched live from GET /api/market-summary (cached 2min on server):
  - BTC Dom: from CoinGecko /global → market_cap_percentage.btc
  - Total MCap: from CoinGecko /global → total_market_cap.usd
  - Fear/Greed: from alternative.me/fng → value + value_classification
  - 24h Vol: from CoinGecko /global → total_volume.usd
  Green dot appears next to label when value is live (not null).
  Color coding: Fear/Greed red ≥75 (extreme greed), amber 55-75, green 45-55, amber 25-45, red <25

---

## Header & Navigation (Panels.jsx — Header function)

Bar: height 46px, bg #0c1018, bottom border.
Left: NEOQUANT logo (blue/green) + 3 tab buttons (Terminal, Heatmap, Screener).
Right: WS status dot (green=connected, dark=offline) + UTC clock + ⚙ API Key button.
Tab switching calls setActiveTab() which renders the corresponding page component.

---

## Heatmap Page (Panels.jsx — HeatmapPage)

15 coins displayed in 5-column grid.
Color: background intensity based on |% change|, direction green/red.
Size/height: proportional to market cap.
Timeframe buttons (1h/4h/24h/7d) multiply base change by 0.3/0.65/1.0/3.5.
Below grid: 8 sector cards (Layer 1, DeFi, AI Tokens, Meme, Infra, NFT, GameFi, Oracle).

---

## Screener Page (Panels.jsx — ScreenerPage)

Table columns: Pair | Price | 24h % | RSI | MACD | Vol/Avg | Signal | Kronos
Signal badges: LONG (green), SHORT (red), WAIT (amber).
Kronos column: ▲ Bull (green) or ▼ Bear (red).
Refresh button regenerates random values (replace with real API data when proxy is live).
Sticky thead for scrolling.

---

## Ticker Bar (Panels.jsx — TickerBar)

Bottom of app, height 26px.
Scrolling marquee of 8 coins showing symbol, price, 24h%.
Animation: CSS translateX -50% over 30s linear infinite (content doubled for seamless loop).
Updates from Zustand prices store.

---

## useOKX Hook (hooks/useOKX.js)

Runs inside TerminalPage (mounted when activeTab === 'terminal').
Fetches on mount and on selectedCoin/timeframe change:
  - fetchCandles()     → /api/candles — also runs every 30s
  - fetchTicker()      → /api/ticker  — also runs every 3s
  - fetchKronos()      → /api/kronos  — also runs every 30s
  - fetchMarketStats() → /api/market-summary — also runs every 120s

Exports:
  useOKX()              — the main hook (call once in TerminalPage)
  fetchExtras(instId)   — { fr, oi, ls } for IndicatorStrip, called in Panels.jsx
  fetchAllTickers()     — used by Watchlist for bulk price refresh

---

## useWebSocket Hook (hooks/useWebSocket.js)

Connects to WS /ws/{selectedCoin.instId} via FastAPI relay.
On message: routes to updatePrice() or updateOrderbook() in Zustand.
Auto-reconnects after 3s on close.
Closes existing connection before opening new one on coin change.
Sets wsStatus: 'connecting' | 'connected' | 'disconnected'.

---

## Kronos Model Integration (TODO)

Current state: /api/kronos endpoint returns a momentum-based simulation.

To integrate real Kronos model:
1. Install model on VPS: pip install -r kronos/requirements.txt
2. Download weights: HuggingFace NeoQuasar/Kronos-small (24.7M params, context 512)
3. Create proxy/kronos_runner.py:

```python
from model import Kronos, KronosTokenizer, KronosPredictor
import pandas as pd

tokenizer = KronosTokenizer.from_pretrained("NeoQuasar/Kronos-Tokenizer-base")
model = Kronos.from_pretrained("NeoQuasar/Kronos-small")
predictor = KronosPredictor(model, tokenizer, max_context=512)

async def run_kronos(candles: list, pred_len: int = 4) -> dict:
    df = pd.DataFrame(candles)[['open','high','low','close','vol']]
    df.columns = ['open','high','low','close','volume']
    lookback = min(400, len(df))
    x_df = df.iloc[-lookback:]
    pred = predictor.predict(df=x_df, pred_len=pred_len, T=1.0, top_p=0.9, sample_count=3)
    last_close = float(df['close'].iloc[-1])
    pred_close = float(pred['close'].iloc[-1])
    pred_change = (pred_close - last_close) / last_close
    return {
        "pred_change_pct": round(pred_change * 100, 3),
        "direction": "bull" if pred_change >= 0 else "bear",
        "target_price": round(pred_close, 4),
        "model": "kronos-small",
    }
```

4. In main.py /api/kronos route, replace simulation block with:
```python
from kronos_runner import run_kronos
candles_data = await okx.get_candles(symbol, bar=bar, limit=400)
kronos_result = await run_kronos(candles_data, pred_len=4)
result = { **kronos_result, "symbol": symbol, "bar": bar, ... }
```

Note: Kronos-small needs ~2GB RAM. Hetzner CX22 has 4GB — sufficient.
Use Kronos-mini (4.1M params, context 2048) if RAM is tight.

---

## Deployment (Hetzner CX22)

Server: Ubuntu 22.04, 2 vCPU, 4GB RAM, €3.79/mo
Setup: bash deploy/setup.sh (run once as root)
Update: bash deploy/update.sh (after code changes)

What setup.sh does:
1. Creates 'neoquant' system user
2. Installs Python 3.11, Node 20, Nginx, ufw
3. Creates Python venv at proxy/.venv
4. Installs all pip + npm dependencies
5. Builds React: npm run build → frontend/dist/
6. Copies dist to /var/www/neoquant/ (Nginx root)
7. Installs systemd service (auto-start + auto-restart)
8. Copies nginx.conf → enables site, removes default
9. Opens ports 22 (SSH) + 80 (HTTP) via ufw

After deploy: http://YOUR_IP → NeoQuant loads on any device.
Logs: journalctl -u neoquant -f
FastAPI docs: http://YOUR_IP/api/docs

Environment (.env):
  ALLOWED_ORIGINS=http://localhost:5173,https://yourdomain.com
  ANTHROPIC_API_KEY=sk-ant-...  (optional, user can enter in UI)

Nginx routes:
  / → /var/www/neoquant (React SPA, try_files index.html fallback)
  /api/ → http://127.0.0.1:8000 (FastAPI)
  /ws/  → http://127.0.0.1:8000 (FastAPI WebSocket, Upgrade headers set)
  /health → http://127.0.0.1:8000/health

---

## Common Tasks for Claude Code

### Add a new coin to watchlist
1. frontend/src/store/useStore.js — add to DEFAULT_COINS array
2. Components auto-update (watchlist, ticker, screener use the array)

### Add a new API endpoint
1. proxy/main.py — add @app.get('/api/new-endpoint') function
2. proxy/okx.py — add method to OKXClient if it's an OKX call
3. frontend/src/hooks/useOKX.js — add fetch function
4. frontend/src/store/useStore.js — add state field + setter if needed

### Change chart indicator colors
ChartCanvas.jsx — drawEma() calls: '#00cc7a' = EMA7, '#f0a800' = EMA30
BB bands: 'rgba(43,143,255,0.22)'

### Add price alerts
1. proxy/main.py — add POST /api/alerts and GET /api/alerts endpoints
2. proxy/ — add alerts.py with SQLite storage (python built-in)
3. frontend — add AlertsPanel component, alert bell icon in Header

### Fix CORS errors
If browser shows "Failed to fetch" or CORS error:
- All API calls must go to /api/... (same origin), NOT to external domains
- The Vite proxy (vite.config.js) forwards /api → :8000 in development
- Nginx forwards /api → :8000 in production
- NEVER call api.anthropic.com or api.okx.com directly from the browser
- Add new external API calls to the FastAPI proxy, then call /api/your-route

### Debug WebSocket issues
- Check wsStatus in Zustand (shown as LIVE/CONNECTING/OFFLINE in header)
- FastAPI logs: journalctl -u neoquant -f | grep ws
- OKX WS URL: wss://ws.okx.com:8443/ws/v5/public
- Subscriptions: tickers, books5, trades channels

---

## External API Free Tiers Used

| API | Endpoint | Limit | Key needed |
|-----|----------|-------|------------|
| OKX market | /api/v5/market/candles etc | 20 req/2s | No |
| OKX WS | wss://ws.okx.com:8443/ws/v5/public | 3 connections | No |
| CoinGecko | /api/v3/global | 30 req/min | No |
| alternative.me | /fng/?limit=1 | unlimited | No |
| Anthropic | /v1/messages | pay per token | Yes (user's key) |

CoinGecko free tier: 30 req/min. We call /global every 2 min = well within limits.
If CoinGecko returns 429, increase CACHE_TTL in market_summary to 300.
