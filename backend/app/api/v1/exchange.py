from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Response
from fastapi.routing import APIRoute

from app.api.v1.tracker import Symbol
from app.services import exchange as market


class MarketRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def guarded(request):
            try:
                return await handle(request)
            except httpx.HTTPStatusError as exc:
                code = 404 if exc.response.status_code == 404 else 503
                raise HTTPException(code, "Provider data unavailable") from exc
            except (
                httpx.HTTPError,
                KeyError,
                TypeError,
                ValueError,
                ArithmeticError,
                IndexError,
            ) as exc:
                raise HTTPException(503, "Provider data unavailable") from exc

        return guarded


router = APIRouter(route_class=MarketRoute)


@router.get("/logo/{symbol}", response_class=Response)
async def logo(symbol: Symbol) -> Response:
    body = await market.cached(
        f"https://images.financialmodelingprep.com/symbol/{symbol}.png", 86400
    )
    return Response(
        body, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"}
    )


@router.get("/indices")
async def indices() -> list[market.Snapshot]:
    return await market.batch(dict.fromkeys(market.INDEX, "Index"))


@router.get("/stocks/{region}")
async def stocks(region: str) -> list[market.Snapshot]:
    return await market.batch(market.UNIVERSE.get(region, {}))


@router.get("/news")
async def news(term: str = "markets") -> list[market.Article]:
    return await market.headlines(term[:60])


@router.get("/global")
async def global_indices() -> list[market.Snapshot]:
    rows = await market.batch(dict.fromkeys(market.GLOBAL, "Index"))
    for item in rows:
        item.name = market.GLOBAL[item.symbol]
    return rows


@router.get("/events/{region}")
async def events(region: str) -> list[market.Event]:
    return await market.calendar(region)


@router.get("/search")
async def search(term: str) -> list[market.Company]:
    return await market.companies(term[:60])


@router.get("/profile/{symbol}")
async def profile(symbol: Symbol) -> market.Profile | None:
    return await market.profile(symbol)


@router.get("/quote/{symbol}")
async def quote(symbol: Symbol) -> market.Snapshot:
    return await market.snapshot(symbol)


@router.get("/bars/{symbol}")
async def bars(
    symbol: Symbol, period: Literal["1d", "5d", "1mo", "3mo", "1y", "5y", "max"] = "1mo"
) -> list[market.Bar]:
    return await market.history(symbol, period)


@router.get("/reports/{symbol}")
async def reports(symbol: Symbol) -> list[market.Year]:
    return await market.reports(symbol)


@router.get("/ownership/{symbol}")
async def ownership(symbol: Symbol) -> market.Ownership | None:
    return await market.ownership(symbol)


@router.get("/band/{symbol}")
async def band(symbol: Symbol) -> market.Band | None:
    return await market.price_band(symbol)
