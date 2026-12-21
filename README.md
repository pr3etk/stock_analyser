# StockIQ

[Open StockIQ](https://stock-iq-gamma.vercel.app/) · [Try the demo](https://stock-iq-gamma.vercel.app/login) · [API documentation](https://stock-iq-api.vercel.app/api/docs)

I wanted a simple way to follow shares in India and the US without switching between two apps. StockIQ lets you look up a stock, check its price history and keep a short watchlist.

## Try it

On the login screen, choose **Open demo** or sign in with `demo@example.com` and `StockIQDemo!`. The demo starts with two example holdings. Your edits stay in your tab and reset when you refresh or sign out.

1. Switch between India and the US in **Markets**. Each dashboard follows 12 selected companies. The heatmap, rankings and screener cover this sample. Trending ranks the largest daily moves in either direction. Sector changes are equal-weight averages.
2. Search for a company or ticker. Try `AAPL`, `RELIANCE.NS` or `INFY.BO`. Compare candles, volume and technical indicators, then open the financial statements or compare a peer.
3. Open **Portfolio** to add virtual dollars or rupees. You can also fund the matching currency on a stock page. Choose Buy, enter a whole number of shares and confirm the order. Try selling part of the position and check your history.

## How paper trading works

The simulator generates up to five levels on each side of a delayed price and updates quantities every two seconds. This is simulated liquidity. There is no exchange order feed, broker connection or transfer of real money. Orders walk the available depth, use a rounded average fill price and require enough cash or shares. Orders beyond displayed depth are rejected. There are no partial fills, fees or short positions.

Accounts keep INR and USD separate. The browser calculates positions and realized gains in minor currency units. Registered users save a personal simulation snapshot, including the latest 200 entries, in PostgreSQL. Version checks prevent stale tabs from overwriting newer changes. There is no authoritative brokerage ledger. Manual holdings remain independent of paper transactions.

## Where the data comes from

Yahoo Finance provides delayed charts, search, news and annual report data. Market cap and ratios are estimates based on year-end shares, equity, net income and dividends. Support and resistance are the lowest low and highest high of up to 20 displayed bars. Indicators need enough history. Charts use [TradingView Lightweight Charts](https://www.tradingview.com/).

NSE, Stock Analysis and Nasdaq provide events and ownership details where available. Fixed NSE circuit bounds are estimates using the published band and previous close. US pauses and dynamic Indian limits are outside the simulator. Company logos use Financial Modeling Prep with an initial as fallback. Providers may throttle requests or omit company data. Six demo symbols have clearly labeled illustrative fallback prices.

## Run it locally

You'll need Python 3.12, Node.js 24, and Docker Compose. From the repository root on macOS or Linux, start PostgreSQL and the API.

```sh
docker compose up -d --wait db
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
export SECRET_KEY="$(openssl rand -hex 32)"
uvicorn app.main:app --reload
```

The API creates its tables on startup. In a second terminal, start the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open [StockIQ locally](http://localhost:5173) or browse the [local API documentation](http://localhost:8000/api/docs).

Run `python -m pytest -q` in the activated backend environment and `node --test tests/market.test.mjs` followed by `npm run build` in `frontend` to check the API and frontend.

## Hosting

The frontend and API run as separate projects on Vercel Hobby. The database runs on Neon Free. The first request after a quiet period may take a few seconds while the database wakes up.

Pushes to `main` deploy two Vercel projects. `stock-iq` builds the frontend and `stock-iq-api` serves the API. Render is optional and its blueprint uses manual deployments to avoid duplicate builds.

For your own deployment, use `backend` as the FastAPI project root and `frontend` as the Vite project root. Set these values in the respective project settings.

| Project | Variable | Purpose |
| --- | --- | --- |
| API | `STOCKIQ_DATABASE_URL` | Neon PostgreSQL connection string with SSL enabled |
| API | `STOCKIQ_SIGNING_KEY` | A randomly generated signing secret |
| API | `STOCKIQ_ORIGINS` | A JSON array containing the frontend origin |
| Frontend | `VITE_API_URL` | The API origin followed by `/api/v1` |

Keep the database URL and signing secret on the server.
