# StockIQ

[Open StockIQ](https://stock-iq-gamma.vercel.app/) · [Try the demo](https://stock-iq-gamma.vercel.app/login) · [API documentation](https://stock-iq-api.vercel.app/api/docs)

I wanted a simple way to follow shares in India and the US without switching between two apps. StockIQ lets you look up a stock, check its price history and keep a short watchlist.

## Try it

On the login screen, choose **Open demo** or sign in with `demo@example.com` and `StockIQDemo!`. The demo starts with two example holdings. Your edits stay in your tab and reset when you refresh or sign out.

1. Select `AAPL` to see Apple in US dollars. Try `RELIANCE.NS` for the NSE or `INFY.BO` for the BSE. Both Indian listings use rupees.
2. Add a ticker to your watchlist so you can return to it quickly.
3. Enter the number of shares and your average purchase price. StockIQ calculates the gain or loss for that holding.

For example, buying five shares at ₹1,400 and seeing the price drop to ₹1,340 means a loss of ₹300. StockIQ keeps each holding in its original currency, so it never adds dollars to rupees.

## Where the data comes from

The React and TypeScript frontend asks a FastAPI server for one month of daily prices from Yahoo Finance. Prices may be delayed. If the provider is unavailable, the demo labels illustrative prices for the six example stocks. Regular accounts show an unavailable message instead.

Registered users sign in with an email and password. The API checks a signed access token before reading or saving that user's watchlist and holdings in PostgreSQL. The demo runs separately in the browser.

## Run it locally

You'll need Python 3.12, Node.js 22.12 or newer, and Docker Compose. From the repository root on macOS or Linux, start PostgreSQL and the API.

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

Run `python -m pytest -q` in the activated backend environment and `npm run build` in `frontend` to check the API and frontend.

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
