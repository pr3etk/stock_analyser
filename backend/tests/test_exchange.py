import pytest

from app.services import exchange as market


@pytest.mark.asyncio
async def test_indices(client, monkeypatch):
    async def fake(url):
        return {
            "chart": {
                "result": [
                    {
                        "meta": {
                            "currency": "USD",
                            "regularMarketPrice": 110,
                            "regularMarketTime": 1,
                            "currentTradingPeriod": {"regular": {"start": 0, "end": 2}},
                        },
                        "indicators": {"quote": [{"close": [100, None, 110]}]},
                    }
                ]
            }
        }

    monkeypatch.setattr(market, "cached", fake)
    response = await client.get("/api/v1/market/indices")
    assert [q["name"] for q in response.json()] == [
        "NIFTY 50",
        "SENSEX",
        "BANK NIFTY",
        "NASDAQ",
        "S&P 500",
    ]
    assert response.json()[0]["change"] == pytest.approx(10)


@pytest.mark.asyncio
async def test_bars(client, monkeypatch):
    async def fake(url):
        assert "range=5y&interval=1wk" in url
        return {
            "chart": {
                "result": [
                    {
                        "timestamp": [1, 2],
                        "indicators": {
                            "quote": [
                                {
                                    "open": [1, None],
                                    "high": [2, None],
                                    "low": [1, None],
                                    "close": [2, None],
                                    "volume": [10, None],
                                }
                            ]
                        },
                    }
                ]
            }
        }

    monkeypatch.setattr(market, "cached", fake)
    assert (await client.get("/api/v1/market/bars/AAPL?period=5y")).json() == [
        dict(time=1, open=1, high=2, low=1, close=2, volume=10)
    ]
    assert (await client.get("/api/v1/market/bars/AAPL?period=bad")).status_code == 422


@pytest.mark.asyncio
async def test_bands(monkeypatch):
    async def fake(url, ttl):
        return "Symbol,Series,Band\nONE,EQ,5\nTWO,EQ,No Band"

    monkeypatch.setattr(market, "cached", fake)
    assert (await market.price_band("ONE.NS")).percent == 5
    assert (await market.price_band("TWO.NS")).percent is None
    assert await market.price_band("THREE.NS") is None


@pytest.mark.asyncio
async def test_stock_discovery(client, monkeypatch):
    async def sample(term):
        return {
            "quotes": [
                dict(
                    symbol="AAPL", exchange="NMS", quoteType="EQUITY", longname="Apple"
                ),
                dict(symbol="ABC.L", exchange="LSE", quoteType="EQUITY"),
                dict(symbol="QQQ", exchange="NMS", quoteType="ETF"),
            ],
            "news": [
                dict(title="Report", link="https://example.org", providerPublishTime=3),
                dict(title="Invalid", link="file:///tmp", providerPublishTime=4),
            ],
        }

    monkeypatch.setattr(market, "search", sample)
    for path in ("search?term=Apple", "news?term=AAPL"):
        assert len((await client.get("/api/v1/market/" + path)).json()) == 1
    p = (await client.get("/api/v1/market/profile/AAPL")).json()
    assert p["name"] == "Apple" and p["logo"].endswith("AAPL.png")


@pytest.mark.asyncio
async def test_merge_statement_periods(monkeypatch):
    async def sample(url, ttl):
        def column(name):
            return {
                "meta": {"type": [name]},
                name: [
                    {
                        "asOfDate": date,
                        "currencyCode": "USD",
                        "reportedValue": {"raw": v},
                    }
                    for date, v in [("2023-12-31", 1), ("2024-12-31", 2)]
                ],
            }

        return {
            "timeseries": {
                "result": [column("annualNetIncome"), column("annualTotalAssets")]
            }
        }

    monkeypatch.setattr(market, "cached", sample)
    rows = await market.reports("AAPL")
    assert rows[0].values == {"NetIncome": 2, "TotalAssets": 2}
    assert rows[1].date == "2023-12-31"


@pytest.mark.asyncio
async def test_provider_error_isolated(client, monkeypatch):
    async def unavailable(url):
        raise market.httpx.ConnectError("upstream offline")

    monkeypatch.setattr(market, "cached", unavailable)
    assert (await client.get("/api/v1/market/quote/AAPL")).status_code == 503
    assert (await client.get("/api/v1/market/indices")).json() == []


def test_legacy_and_invalid_portfolios():
    from app.api.v1.tracker import Tracker

    assert Tracker(watch=["MSFT"]).revision == 0
    with pytest.raises(ValueError):
        Tracker(paper=dict(cash=dict(USD=-1, INR=0), orders=[], holdings={}))


@pytest.mark.asyncio
async def test_us_stock_statistics(monkeypatch):
    async def stats(symbol):
        return {
            "earningsdate": "Dec 02, 2030",
            "sharesInstitutions": "70%",
            "sharesInsiders": "3.5%",
        }

    monkeypatch.setattr(market, "statistics", stats)
    assert (await market.earnings_event("AAPL")).date == "2030-12-02"
    assert (await market.ownership("AAPL")).groups == {
        "Institutions": 70,
        "Insiders": 3.5,
        "Other": 26.5,
    }


@pytest.mark.asyncio
async def test_company_rss(monkeypatch):
    async def sample(url, ttl):
        if "search?" in url:
            return {"news": []}
        return b"<rss><channel><item><title>Results</title><link>https://example.org</link><pubDate>Mon, 14 Dec 2026 14:00:00 +0000</pubDate></item></channel></rss>"

    monkeypatch.setattr(market, "cached", sample)
    assert (await market.headlines("TCS.NS"))[0].title == "Results"
