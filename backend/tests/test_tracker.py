import httpx
import pytest

from app.api.v1.tracker import Tracker
from app.core.database import _clean_db_url

pytestmark = pytest.mark.asyncio


@pytest.mark.parametrize("ticker,currency", [
    ("AAPL", "USD"), ("RELIANCE.NS", "INR"), ("INFY.BO", "INR")
])
async def test_daily_prices(client, monkeypatch, ticker, currency):
    async def fetch(self, url, **kwargs):
        assert url.endswith("/" + ticker)
        return httpx.Response(200, request=httpx.Request("GET", url), json={
            "chart": {"result": [{
                "meta": {"currency": currency},
                "timestamp": [1704067200, 1704153600],
                "indicators": {"quote": [{"close": [123.45, None]}]},
            }]}
        })

    monkeypatch.setattr(httpx.AsyncClient, "get", fetch)
    response = await client.request("GET", "/api/v1/prices/" + ticker)
    assert response.status_code == 200
    assert response.json() == [{"date": "2024-01-01", "price": 123.45}]


async def test_tracker_requires_login(client):
    assert (await client.get("/api/v1/tracker")).status_code == 401
    assert (await client.put("/api/v1/tracker", json={})).status_code == 401


async def test_demo_address_reserved(client):
    response = await client.post("/api/v1/auth/register", json={
        "email": "demo@example.com", "password": "test-only", "username": "someone",
    })
    assert response.status_code == 400


async def test_invalid_holdings():
    with pytest.raises(ValueError):
        Tracker(positions={"AAPL": {"shares": -1, "cost": 2}})


async def test_neon_url():
    url, options = _clean_db_url("postgresql://example.com/db?sslmode=require&channel_binding=require")
    assert url == "postgresql+asyncpg://example.com/db"
    assert options == {"ssl": True}
