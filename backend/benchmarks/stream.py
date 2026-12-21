"""Local prototype check. Run python -m benchmarks.stream from backend with Redis on 6380."""
import asyncio
import json
import secrets
import socket
from types import SimpleNamespace
from unittest.mock import patch

import pandas as pd
import uvicorn
from fastapi import FastAPI
from websockets.asyncio.client import connect

from app.api.v1 import ws
from app.core import cache
from app.services import market_data

CLIENTS = 60


async def run():
    app = FastAPI()
    app.include_router(ws.router, prefix="/api/v1/ws")
    ticker = "TEST" + secrets.token_hex(4).upper()
    key = "quote:" + ticker
    cache.settings.REDIS_URL = "redis://127.0.0.1:6380/15"
    await cache.init_cache()
    redis = await cache.get_redis()
    if redis is None:
        raise RuntimeError("Start the local Compose Redis service first")

    async def receive(uri, ready, release):
        async with connect(uri, close_timeout=2) as client:
            count = 0
            while not release.is_set():
                event = json.loads(await client.recv())
                assert event["type"] == "price_update" and event["ticker"] == ticker
                assert event["price"] == 101.0
                count += 1
                if count == 1:
                    ready.put_nowait(client)
            return count

    bars = pd.DataFrame({"Close": [100, 101], "Volume": [50, 60]})
    with patch.object(market_data.yf, "Ticker", return_value=SimpleNamespace(info={})), \
         patch.object(market_data.yf, "download", return_value=bars) as download, \
         socket.socket() as sock:
        service = market_data.market_data_service
        try:
            for _ in range(CLIENTS):
                assert (await service.get_quote(ticker)).price == 101
            assert download.call_count == 1 and 0 < await redis.ttl(key) <= 60
            print(f"{CLIENTS} sequential quote reads, simulated downloads = {download.call_count}")
            sock.bind(("127.0.0.1", 0))
            uri = f"ws://127.0.0.1:{sock.getsockname()[1]}/api/v1/ws/stocks/{ticker}"
            server = uvicorn.Server(uvicorn.Config(app, log_level="critical", lifespan="off",
                                                   timeout_graceful_shutdown=1))
            task = asyncio.create_task(server.serve(sockets=[sock]))
            clients = []
            try:
                while not server.started:
                    if task.done():
                        raise RuntimeError("Server failed to start")
                    await asyncio.sleep(0.02)
                ready, release = asyncio.Queue(), asyncio.Event()
                clients = [asyncio.create_task(receive(uri, ready, release)) for _ in range(CLIENTS)]
                active = [await ready.get() for _ in clients]
                assert len(ws.manager.active[ticker]) == CLIENTS
                await asyncio.sleep(6)
                assert all(client.close_code is None for client in active)
                release.set()
                counts = await asyncio.gather(*clients)
                assert min(counts) >= 2 and download.call_count == 1
                print(f"{CLIENTS} simultaneous clients, each received multiple valid frames")
                print("Simulated downloads including warm-up:", download.call_count)
            finally:
                for client in clients:
                    client.cancel()
                await asyncio.gather(*clients, return_exceptions=True)
                server.should_exit = True
                await task
        finally:
            await redis.delete(key)
            await redis.aclose()


if __name__ == "__main__":
    asyncio.run(asyncio.wait_for(run(), timeout=35))
