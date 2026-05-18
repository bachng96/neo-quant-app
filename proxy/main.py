"""
NeoQuant — FastAPI Proxy Server
Proxies OKX public API to bypass browser CORS restrictions.
Also proxies Anthropic AI calls so the browser can avoid direct API calls
and use a server-side ANTHROPIC_API_KEY.
Runs on http://localhost:8000 (local) or your Hetzner VPS.
"""

import asyncio
import json
import os
import time
from typing import Optional

import httpx
import websockets
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from indicators import compute_indicators
from okx import OKXClient

load_dotenv()

# ── App setup ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="NeoQuant Proxy",
    description="OKX market data proxy — bypasses CORS for browser access",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

# Allow requests from frontend (local dev + production)
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173",
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

okx = OKXClient()

# ── Simple in-memory cache (avoids hammering OKX on every render) ─────────────
_cache: dict = {}
CACHE_TTL = 5  # seconds for price data
CACHE_TTL_CANDLES = 15  # seconds for candle data


def get_cache(key: str) -> Optional[dict]:
    entry = _cache.get(key)
    if entry and time.time() - entry["ts"] < entry["ttl"]:
        return entry["data"]
    return None


def set_cache(key: str, data: dict, ttl: int = CACHE_TTL):
    _cache[key] = {"data": data, "ts": time.time(), "ttl": ttl}


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok", "exchange": "OKX", "version": "1.0.0"}


# ── Ticker — live price + 24h stats ──────────────────────────────────────────
@app.get("/api/ticker/{symbol}")
async def ticker(symbol: str):
    """
    GET /api/ticker/BTC-USDT-SWAP
    Returns live price, 24h change, high, low, volume.
    OKX instId format: BTC-USDT (spot) or BTC-USDT-SWAP (perp futures)
    """
    cache_key = f"ticker:{symbol}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    data = await okx.get_ticker(symbol)
    set_cache(cache_key, data, ttl=3)
    return data


# ── All tickers (for watchlist) ───────────────────────────────────────────────
@app.get("/api/tickers")
async def tickers(instType: str = "SWAP"):
    """
    GET /api/tickers?instType=SWAP
    Returns all tickers for watchlist. instType: SPOT | SWAP | FUTURES
    """
    cache_key = f"tickers:{instType}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    data = await okx.get_all_tickers(instType)
    set_cache(cache_key, data, ttl=5)
    return data


# ── Candlestick / OHLCV ───────────────────────────────────────────────────────
@app.get("/api/candles/{symbol}")
async def candles(
    symbol: str,
    bar: str = Query("15m", description="1m 5m 15m 1H 4H 1D"),
    limit: int = Query(200, ge=1, le=300),
):
    """
    GET /api/candles/BTC-USDT-SWAP?bar=15m&limit=200
    Returns OHLCV candles + pre-computed indicators (EMA7, EMA30, RSI, MACD, BB).
    """
    cache_key = f"candles:{symbol}:{bar}:{limit}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    raw = await okx.get_candles(symbol, bar=bar, limit=limit)
    # Compute indicators server-side so frontend stays lean
    result = compute_indicators(raw)
    set_cache(cache_key, result, ttl=CACHE_TTL_CANDLES)
    return result


# ── Order book ────────────────────────────────────────────────────────────────
@app.get("/api/orderbook/{symbol}")
async def orderbook(symbol: str, sz: int = Query(20, ge=1, le=400)):
    """
    GET /api/orderbook/BTC-USDT-SWAP?sz=20
    Returns bids and asks up to `sz` levels deep.
    """
    cache_key = f"ob:{symbol}:{sz}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    data = await okx.get_orderbook(symbol, sz=sz)
    set_cache(cache_key, data, ttl=2)
    return data


# ── Funding rate (perpetual swaps) ────────────────────────────────────────────
@app.get("/api/funding-rate/{symbol}")
async def funding_rate(symbol: str):
    """
    GET /api/funding-rate/BTC-USDT-SWAP
    Returns current and next funding rate.
    """
    cache_key = f"fr:{symbol}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    data = await okx.get_funding_rate(symbol)
    set_cache(cache_key, data, ttl=30)
    return data


# ── Open interest ─────────────────────────────────────────────────────────────
@app.get("/api/open-interest/{symbol}")
async def open_interest(symbol: str):
    """
    GET /api/open-interest/BTC-USDT-SWAP
    Returns open interest in contracts and USD.
    """
    cache_key = f"oi:{symbol}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    data = await okx.get_open_interest(symbol)
    set_cache(cache_key, data, ttl=15)
    return data


# ── Long/short ratio ──────────────────────────────────────────────────────────
@app.get("/api/long-short/{symbol}")
async def long_short(symbol: str, period: str = "5m"):
    """
    GET /api/long-short/BTC-USDT-SWAP?period=5m
    Returns long/short account ratio for sentiment.
    """
    cache_key = f"ls:{symbol}:{period}"
    cached = get_cache(cache_key)
    if cached:
        return cached

    data = await okx.get_long_short_ratio(symbol, period)
    set_cache(cache_key, data, ttl=30)
    return data


# ── Market summary (BTC dom, Fear & Greed, total mcap) ───────────────────────
@app.get("/api/market-summary")
async def market_summary():
    """
    GET /api/market-summary
    Returns: BTC dominance, Fear & Greed index, total market cap, 24h volume.
    Sources:
      - BTC/ETH prices: OKX public API (free)
      - Fear & Greed: alternative.me (free, no key)
      - Global market cap: CoinGecko /global (free tier, no key)
    """
    cached = get_cache("market_summary")
    if cached:
        return cached

    result = {
        "btc_price": None, "btc_change_24h": None,
        "eth_price": None, "eth_change_24h": None,
        "btc_dominance": None,
        "total_market_cap": None,
        "total_volume_24h": None,
        "fear_greed_value": None,
        "fear_greed_label": None,
    }

    async with httpx.AsyncClient(timeout=8.0) as client:
        # 1. OKX prices
        try:
            btc = await okx.get_ticker("BTC-USDT-SWAP")
            eth = await okx.get_ticker("ETH-USDT-SWAP")
            result["btc_price"] = btc.get("price")
            result["btc_change_24h"] = btc.get("change_24h")
            result["eth_price"] = eth.get("price")
            result["eth_change_24h"] = eth.get("change_24h")
        except Exception:
            pass

        # 2. Fear & Greed Index — alternative.me (completely free)
        try:
            fg = await client.get("https://api.alternative.me/fng/?limit=1")
            fg_data = fg.json().get("data", [{}])[0]
            result["fear_greed_value"] = int(fg_data.get("value", 0))
            result["fear_greed_label"] = fg_data.get("value_classification", "")
        except Exception:
            pass

        # 3. Global market cap + BTC dominance — CoinGecko free tier (no key)
        try:
            cg = await client.get(
                "https://api.coingecko.com/api/v3/global",
                headers={"Accept": "application/json"},
            )
            cg_data = cg.json().get("data", {})
            result["btc_dominance"] = round(
                cg_data.get("market_cap_percentage", {}).get("btc", 0), 2
            )
            mcaps = cg_data.get("total_market_cap", {})
            vols = cg_data.get("total_volume", {})
            result["total_market_cap"] = mcaps.get("usd")
            result["total_volume_24h"] = vols.get("usd")
        except Exception:
            pass

    set_cache("market_summary", result, ttl=120)  # refresh every 2 min
    return result


# ── Kronos Forecast — simulated until Kronos model is installed ───────────────
@app.get("/api/kronos/{symbol}")
async def kronos_forecast(symbol: str, bar: str = "15m"):
    """
    GET /api/kronos/BTC-USDT-SWAP?bar=15m
    Returns Kronos AI model price forecast.
    Currently returns a structured simulation. Once the Kronos model is
    installed (see README — Kronos section), replace the simulation block
    with actual model inference via KronosPredictor.
    """
    cached = get_cache(f"kronos:{symbol}:{bar}")
    if cached:
        return cached

    # ── TODO: Replace this block with real Kronos inference ──────────────────
    # from kronos_runner import run_kronos   # your wrapper around KronosPredictor
    # result = await run_kronos(symbol, bar)
    # ─────────────────────────────────────────────────────────────────────────

    # Simulation using latest candle data from OKX
    import random, math
    try:
        candles_data = await okx.get_candles(symbol, bar=bar, limit=30)
        if not candles_data:
            raise ValueError("no candles")
        closes = [c["close"] for c in candles_data]
        last_close = closes[-1]
        # Simple momentum signal as placeholder
        sma5 = sum(closes[-5:]) / 5
        sma10 = sum(closes[-10:]) / min(10, len(closes))
        momentum = (sma5 - sma10) / sma10
        bull_prob = min(0.85, max(0.15, 0.5 + momentum * 15))
        pred_change = momentum * 0.8 + random.uniform(-0.003, 0.003)
        target = last_close * (1 + pred_change)
        confidence = 55 + abs(momentum) * 500
        confidence = min(88, max(52, confidence))
    except Exception:
        last_close = 0
        bull_prob = 0.5
        pred_change = 0.0
        target = 0
        confidence = 60

    bear_prob = 1 - bull_prob
    result = {
        "symbol": symbol,
        "bar": bar,
        "pred_change_pct": round(pred_change * 100, 3),
        "direction": "bull" if pred_change >= 0 else "bear",
        "bull_prob": round(bull_prob * 100, 1),
        "bear_prob": round(bear_prob * 100, 1),
        "target_price": round(target, 4) if target else None,
        "confidence": round(confidence, 1),
        "forecast_4": [
            {"dir": "bull" if (pred_change + random.uniform(-0.005, 0.005)) >= 0 else "bear"}
            for _ in range(4)
        ],
        "model": "kronos-simulation",  # change to "kronos-small" once installed
    }
    set_cache(f"kronos:{symbol}:{bar}", result, ttl=30)
    return result

class AIRequest(BaseModel):
    message: str
    api_key: Optional[str] = None  # optional user's Anthropic key, sent from browser
    context: dict = {}             # market context (price, indicators, etc.)


@app.post("/api/ai/chat")
async def ai_chat(req: AIRequest):
    """
    POST /api/ai/chat
    Proxies the request to Anthropic server-side.
    Uses ANTHROPIC_API_KEY from .env by default, or a user-provided browser key.
    """
    api_key = (req.api_key or os.getenv("ANTHROPIC_API_KEY") or "").strip()
    if not api_key or not api_key.startswith("sk-"):
        raise HTTPException(status_code=400, detail="Missing or invalid Anthropic API key. Add ANTHROPIC_API_KEY to .env or enter a key in the app.")

    ctx = req.context
    model = os.getenv("ANTHROPIC_MODEL", "claude-sonnet-4-20250514")
    system_prompt = f"""You are an expert crypto scalping advisor with deep knowledge of technical analysis.

Current market context:
- Pair: {ctx.get('symbol', 'Unknown')}/USDT on OKX perpetual futures
- Price: ${ctx.get('price', 'N/A')} | 24h change: {ctx.get('change_24h', 'N/A')}%
- Timeframe: {ctx.get('timeframe', '15m')}
- EMA7: {ctx.get('ema7', 'N/A')} | EMA30: {ctx.get('ema30', 'N/A')}
- RSI(14): {ctx.get('rsi', 'N/A')} [{ctx.get('rsi_signal', '')}]
- MACD: {ctx.get('macd', 'N/A')} | Signal: {ctx.get('macd_signal', 'N/A')}
- Bollinger Band position: {ctx.get('bb_position', 'N/A')}
- Funding rate: {ctx.get('funding_rate', 'N/A')}
- Open interest: {ctx.get('oi', 'N/A')}

Give concise, actionable scalping advice in 3-4 sentences. Include specific entry price, take profit (TP), and stop loss (SL) levels. End your response with exactly one word on a new line: LONG, SHORT, or WAIT."""

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": api_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": model,
                    "max_tokens": 1000,
                    "system": system_prompt,
                    "messages": [{"role": "user", "content": req.message}],
                },
            )

            if response.status_code == 401:
                raise HTTPException(status_code=401, detail="Invalid Anthropic API key. Check your key at console.anthropic.com")
            if response.status_code == 429:
                raise HTTPException(status_code=429, detail="Anthropic rate limit hit. Wait a moment and try again.")
            if response.status_code != 200:
                detail = response.text[:300]
                raise HTTPException(status_code=502, detail=f"Anthropic API error: {response.status_code} {detail}")

            data = response.json()
            text = data.get("content", [{}])[0].get("text", "No response received.")

            # Detect signal from last word
            last_word = text.strip().split()[-1].upper() if text.strip() else "WAIT"
            signal = last_word if last_word in ("LONG", "SHORT", "WAIT") else "WAIT"

            return {
                "text": text,
                "signal": signal,
                "usage": data.get("usage", {}),
                "model": model,
            }

    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Anthropic API timeout. Try again.")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI request failed: {str(e)}")


# ── WebSocket relay — streams OKX live data to browser ───────────────────────
@app.websocket("/ws/{symbol}")
async def websocket_relay(websocket: WebSocket, symbol: str):
    """
    WS /ws/BTC-USDT-SWAP
    Relays OKX public WebSocket stream to the browser.
    Sends: { type: "ticker" | "orderbook" | "trades", data: {...} }
    """
    await websocket.accept()

    okx_ws_url = "wss://ws.okx.com:8443/ws/v5/public"

    subscribe_msg = json.dumps({
        "op": "subscribe",
        "args": [
            {"channel": "tickers", "instId": symbol},
            {"channel": "books5", "instId": symbol},
            {"channel": "trades", "instId": symbol},
        ],
    })

    try:
        async with websockets.connect(okx_ws_url, ping_interval=20) as okx_ws:
            await okx_ws.send(subscribe_msg)

            async def receive_from_okx():
                async for raw in okx_ws:
                    try:
                        msg = json.loads(raw)
                        if "data" not in msg:
                            continue

                        channel = msg.get("arg", {}).get("channel", "")
                        payload = msg["data"][0] if msg["data"] else {}

                        if channel == "tickers":
                            last = float(payload.get("last", 0))
                            open_24h = float(payload.get("open24h", 0))
                            change_24h = ((last - open_24h) / open_24h * 100) if open_24h else 0
                            await websocket.send_json({
                                "type": "ticker",
                                "data": {
                                    "symbol": symbol,
                                    "price": last,
                                    "change_24h": round(change_24h, 4),
                                    "high_24h": float(payload.get("high24h", 0)),
                                    "low_24h": float(payload.get("low24h", 0)),
                                    "vol_24h": float(payload.get("vol24h", 0)),
                                    "open_24h": open_24h,
                                },
                            })
                        elif channel == "books5":
                            await websocket.send_json({
                                "type": "orderbook",
                                "data": {
                                    "symbol": symbol,
                                    "asks": [[float(p), float(s)] for p, s, *_ in payload.get("asks", [])],
                                    "bids": [[float(p), float(s)] for p, s, *_ in payload.get("bids", [])],
                                },
                            })
                        elif channel == "trades":
                            await websocket.send_json({
                                "type": "trade",
                                "data": {
                                    "symbol": symbol,
                                    "price": float(payload.get("px", 0)),
                                    "size": float(payload.get("sz", 0)),
                                    "side": payload.get("side", ""),
                                    "ts": payload.get("ts", ""),
                                },
                            })
                    except Exception:
                        continue

            await receive_from_okx()

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
