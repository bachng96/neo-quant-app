"""
Technical Indicators — computed server-side from OHLCV candle data.
All functions take a list of candle dicts and return enriched data.
"""

from typing import List, Dict, Any


def ema(values: list, period: int) -> list:
    """Exponential Moving Average."""
    if not values:
        return []
    k = 2 / (period + 1)
    result = []
    e = values[0]
    for v in values:
        e = v * k + e * (1 - k)
        result.append(round(e, 8))
    return result


def sma(values: list, period: int) -> list:
    """Simple Moving Average."""
    result = []
    for i in range(len(values)):
        if i < period - 1:
            result.append(None)
        else:
            result.append(round(sum(values[i - period + 1:i + 1]) / period, 8))
    return result


def rsi(closes: list, period: int = 14) -> list:
    """Relative Strength Index."""
    if len(closes) < period + 1:
        return [None] * len(closes)

    result = [None] * period
    gains, losses = 0.0, 0.0

    for i in range(1, period + 1):
        d = closes[i] - closes[i - 1]
        if d > 0:
            gains += d
        else:
            losses -= d

    avg_gain = gains / period
    avg_loss = losses / period

    if avg_loss == 0:
        result.append(100.0)
    else:
        rs = avg_gain / avg_loss
        result.append(round(100 - 100 / (1 + rs), 4))

    for i in range(period + 1, len(closes)):
        d = closes[i] - closes[i - 1]
        gain = d if d > 0 else 0
        loss = -d if d < 0 else 0
        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period
        if avg_loss == 0:
            result.append(100.0)
        else:
            rs = avg_gain / avg_loss
            result.append(round(100 - 100 / (1 + rs), 4))

    return result


def macd(closes: list, fast: int = 12, slow: int = 26, signal: int = 9):
    """MACD line, signal line, and histogram."""
    ema_fast = ema(closes, fast)
    ema_slow = ema(closes, slow)
    macd_line = [round(f - s, 8) for f, s in zip(ema_fast, ema_slow)]
    signal_line = ema(macd_line, signal)
    histogram = [round(m - s, 8) for m, s in zip(macd_line, signal_line)]
    return macd_line, signal_line, histogram


def bollinger_bands(closes: list, period: int = 20, std_dev: float = 2.0):
    """Bollinger Bands — upper, middle (SMA), lower."""
    middle = sma(closes, period)
    upper, lower = [], []

    for i in range(len(closes)):
        if i < period - 1 or middle[i] is None:
            upper.append(None)
            lower.append(None)
        else:
            window = closes[i - period + 1:i + 1]
            mean = middle[i]
            variance = sum((v - mean) ** 2 for v in window) / period
            sd = variance ** 0.5
            upper.append(round(mean + std_dev * sd, 8))
            lower.append(round(mean - std_dev * sd, 8))

    return upper, middle, lower


def volume_moving_avg(volumes: list, period: int) -> list:
    return sma(volumes, period)


def compute_indicators(candles: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Takes raw candle list, returns enriched dict with:
    - candles: original OHLCV
    - indicators: all computed series (same index as candles)
    - summary: latest values only (for the indicator strip)
    """
    if not candles:
        return {"candles": [], "indicators": {}, "summary": {}}

    closes = [c["close"] for c in candles]
    highs = [c["high"] for c in candles]
    lows = [c["low"] for c in candles]
    volumes = [c["vol"] for c in candles]

    # EMA series
    ema7 = ema(closes, 7)
    ema25 = ema(closes, 25)
    ema30 = ema(closes, 30)
    ema99 = ema(closes, 99)

    # RSI
    rsi14 = rsi(closes, 14)

    # MACD
    macd_line, signal_line, histogram = macd(closes, 12, 26, 9)

    # Bollinger Bands
    bb_upper, bb_middle, bb_lower = bollinger_bands(closes, 20, 2.0)

    # Volume MAs
    mavol5 = volume_moving_avg(volumes, 5)
    mavol10 = volume_moving_avg(volumes, 10)

    # Latest values for summary
    last_close = closes[-1] if closes else 0
    last_rsi = next((v for v in reversed(rsi14) if v is not None), None)
    last_macd = macd_line[-1] if macd_line else 0
    last_signal = signal_line[-1] if signal_line else 0
    last_hist = histogram[-1] if histogram else 0
    last_bb_upper = next((v for v in reversed(bb_upper) if v is not None), None)
    last_bb_lower = next((v for v in reversed(bb_lower) if v is not None), None)
    last_bb_middle = next((v for v in reversed(bb_middle) if v is not None), None)

    # BB position label
    bb_pos = "Mid"
    if last_bb_upper and last_close >= last_bb_upper:
        bb_pos = "Upper"
    elif last_bb_lower and last_close <= last_bb_lower:
        bb_pos = "Lower"

    # RSI signal
    rsi_signal = "Neutral"
    if last_rsi:
        if last_rsi >= 70:
            rsi_signal = "Overbought"
        elif last_rsi <= 30:
            rsi_signal = "Oversold"
        elif last_rsi >= 55:
            rsi_signal = "Bullish"
        elif last_rsi <= 45:
            rsi_signal = "Bearish"

    return {
        "candles": candles,
        "indicators": {
            "ema7": ema7,
            "ema25": ema25,
            "ema30": ema30,
            "ema99": ema99,
            "rsi14": rsi14,
            "macd_line": macd_line,
            "macd_signal": signal_line,
            "macd_hist": histogram,
            "bb_upper": bb_upper,
            "bb_middle": bb_middle,
            "bb_lower": bb_lower,
            "mavol5": mavol5,
            "mavol10": mavol10,
        },
        "summary": {
            "ema7": round(ema7[-1], 4) if ema7 else None,
            "ema25": round(ema25[-1], 4) if ema25 else None,
            "ema30": round(ema30[-1], 4) if ema30 else None,
            "ema99": round(ema99[-1], 4) if ema99 else None,
            "rsi": round(last_rsi, 2) if last_rsi else None,
            "rsi_signal": rsi_signal,
            "macd": round(last_macd, 4),
            "macd_signal": round(last_signal, 4),
            "macd_hist": round(last_hist, 4),
            "bb_upper": round(last_bb_upper, 4) if last_bb_upper else None,
            "bb_middle": round(last_bb_middle, 4) if last_bb_middle else None,
            "bb_lower": round(last_bb_lower, 4) if last_bb_lower else None,
            "bb_position": bb_pos,
            "vol": round(volumes[-1], 4) if volumes else None,
            "mavol5": round(next((v for v in reversed(mavol5) if v is not None), 0), 4),
            "mavol10": round(next((v for v in reversed(mavol10) if v is not None), 0), 4),
        },
    }
