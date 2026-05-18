# NeoQuant — Personal Crypto Trading Terminal

## Project Structure
```
neoquant/
├── frontend/          # React + Vite app
│   ├── src/
│   │   ├── components/   # UI components
│   │   ├── hooks/        # Custom hooks (WebSocket, OKX data)
│   │   ├── store/        # Zustand global state
│   │   ├── utils/        # Formatters, indicator math
│   │   └── styles/       # Global CSS variables
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── proxy/             # Python FastAPI server
│   ├── main.py           # Main proxy + WebSocket relay
│   ├── okx.py            # OKX API client
│   ├── indicators.py     # RSI, EMA, MACD, BB calculations
│   ├── requirements.txt
│   └── .env.example
└── deploy/            # Hetzner VPS deployment
    ├── nginx.conf
    ├── neoquant.service  # systemd service
    └── setup.sh          # One-command server setup
```

## Quick Start (Local Dev)
```bash
# Terminal 1 — proxy server
cd proxy && pip install -r requirements.txt && uvicorn main:app --reload --port 8000

# Terminal 2 — frontend
cd frontend && npm install && npm run dev
```

## Deploy to Hetzner
```bash
# On your VPS after SSH:
bash deploy/setup.sh
```
