"""Bounded, per-process cache for public data only."""

import asyncio
import re
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree
from datetime import datetime, timedelta, timezone
from time import monotonic
from urllib.parse import quote

import httpx
from pydantic import BaseModel
from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

YAHOO = "https://query1.finance.yahoo.com"
INDEX = {
    "^NSEI": "NIFTY 50",
    "^BSESN": "SENSEX",
    "^NSEBANK": "BANK NIFTY",
    "^IXIC": "NASDAQ",
    "^GSPC": "S&P 500",
}
_cache = {}
_pending = {}


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=0.2),
    retry=retry_if_exception_type(httpx.TransportError),
    reraise=True,
)
async def fetch(url: str):
    async with httpx.AsyncClient(
        timeout=5, headers={"User-Agent": "Mozilla/5.0 StockIQ"}
    ) as client:
        res = await client.get(url)
        res.raise_for_status()
        if url.endswith(".png"):
            if len(res.content) > 500000 or not res.content.startswith(
                b"\x89PNG\r\n\x1a\n"
            ):
                raise ValueError("No logo")
            return res.content
        if url.startswith("https://stockanalysis.com/"):
            # Retain just the three labels rather than caching whole company pages.
            return dict(
                re.findall(
                    r'id:"(earningsdate|sharesInstitutions|sharesInsiders)",title:"[^"]+",value:"([^"]+)"',
                    res.text,
                )
            )
        if url.startswith("https://feeds.finance.yahoo.com/"):
            return res.content
        if url.endswith(".csv"):
            return res.text
        return res.json()


async def cached(url: str, ttl=180):
    expires, result = _cache.get(url, (0, None))
    if expires > monotonic():
        return result
    if url not in _pending:
        task = asyncio.create_task(fetch(url))
        _pending[url] = task
        task.add_done_callback(lambda _: _pending.pop(url, None))
    result = await asyncio.shield(_pending[url])
    if len(_cache) >= 150:
        _cache.pop(next(iter(_cache)))
    _cache[url] = monotonic() + ttl, result
    return result


class Snapshot(BaseModel):
    opening: float | None
    dayHigh: float | None
    dayLow: float | None
    previous: float | None
    symbol: str
    name: str
    currency: str
    price: float
    change: float
    at: int
    trace: list[float]
    volume: int | None
    high: float | None
    low: float | None
    sector: str
    start: int
    end: int


async def snapshot(symbol: str, sector="") -> Snapshot:
    raw = await cached(
        f"{YAHOO}/v8/finance/chart/{quote(symbol)}?range=1mo&interval=1d"
    )
    result = raw["chart"]["result"][0]
    m = result["meta"]
    expected = "INR" if symbol.endswith((".NS", ".BO")) else "USD"
    if not symbol.startswith("^") and (
        m["currency"] != expected or m.get("instrumentType", "EQUITY") != "EQUITY"
    ):
        raise ValueError("Unsupported listing")
    prices = [p for p in result["indicators"]["quote"][0]["close"] if p]
    price = m["regularMarketPrice"]
    change = m.get("regularMarketChangePercent")
    if change is None:
        prior = prices[-2] if len(prices) >= 2 else m["chartPreviousClose"]
        change = (price / prior - 1) * 100
    session = m["currentTradingPeriod"]["regular"]
    return Snapshot(
        symbol=symbol,
        name=INDEX.get(symbol) or m.get("shortName") or symbol,
        opening=result["indicators"]["quote"][0]["open"][-1]
        if result["indicators"]["quote"][0].get("open")
        else None,
        dayHigh=m.get("regularMarketDayHigh"),
        dayLow=m.get("regularMarketDayLow"),
        previous=prices[-2] if len(prices) > 1 else None,
        currency=m["currency"],
        price=price,
        change=change,
        at=m["regularMarketTime"],
        trace=prices,
        volume=m.get("regularMarketVolume"),
        high=m.get("fiftyTwoWeekHigh"),
        low=m.get("fiftyTwoWeekLow"),
        sector=sector,
        start=session["start"],
        end=session["end"],
    )


async def batch(group: dict[str, str]) -> list[Snapshot]:
    limit = asyncio.Semaphore(5)

    async def read(s, sector):
        async with limit:
            try:
                return await snapshot(s, sector)
            except (
                httpx.HTTPError,
                KeyError,
                ValueError,
                TypeError,
                IndexError,
                ArithmeticError,
            ):
                return None

    return [
        q for q in await asyncio.gather(*(read(*item) for item in group.items())) if q
    ]


UNIVERSE = {
    "IN": {
        "TCS.NS": "Technology",
        "INFY.NS": "Technology",
        "WIPRO.NS": "Technology",
        "HDFCBANK.NS": "Finance",
        "ICICIBANK.NS": "Finance",
        "SBIN.NS": "Finance",
        "ITC.NS": "Consumer",
        "HINDUNILVR.NS": "Consumer",
        "TITAN.NS": "Consumer",
        "RELIANCE.NS": "Energy",
        "ONGC.NS": "Energy",
        "BPCL.NS": "Energy",
    },
    "US": {
        "AAPL": "Technology",
        "MSFT": "Technology",
        "NVDA": "Technology",
        "JPM": "Finance",
        "BAC": "Finance",
        "GS": "Finance",
        "WMT": "Consumer",
        "COST": "Consumer",
        "KO": "Consumer",
        "XOM": "Energy",
        "CVX": "Energy",
        "COP": "Energy",
    },
}


class Article(BaseModel):
    title: str
    publisher: str
    url: str
    time: int


async def search(term: str):
    return await cached(f"{YAHOO}/v1/finance/search?q={quote(term, safe='')}", 600)


async def headlines(term: str) -> list[Article]:
    data = await search(term)
    if not data.get("news") and re.fullmatch(
        r"[A-Z][A-Z0-9&-]{0,19}(?:\.NS|\.BO)?", term
    ):
        region = "IN" if term.endswith((".NS", ".BO")) else "US"
        url = f"https://feeds.finance.yahoo.com/rss/2.0/headline?s={quote(term)}&region={region}&lang=en-{region}"
        try:
            root = ElementTree.fromstring(await cached(url, 600))
        except (ElementTree.ParseError, httpx.HTTPError):
            return []
        return [
            Article(
                title=node.findtext("title"),
                publisher="Yahoo Finance feed",
                url=node.findtext("link"),
                time=int(parsedate_to_datetime(node.findtext("pubDate")).timestamp()),
            )
            for node in root.findall("./channel/item")[:10]
            if node.findtext("link", "").startswith("https://")
            and node.findtext("pubDate")
            and node.findtext("title")
        ]
    return [
        Article(
            title=n["title"],
            publisher=n.get("publisher") or "Yahoo Finance",
            url=n["link"],
            time=n["providerPublishTime"],
        )
        for n in data.get("news", [])
        if n.get("link", "").startswith("https://")
        and n.get("title")
        and n.get("providerPublishTime")
    ]


GLOBAL = {
    "^FTSE": "FTSE 100",
    "^N225": "Nikkei 225",
    "^HSI": "Hang Seng",
    "^GDAXI": "DAX",
}


class Event(BaseModel):
    symbol: str
    date: str
    purpose: str


async def statistics(symbol: str) -> dict[str, str]:
    return await cached(
        f"https://stockanalysis.com/stocks/{quote(symbol.lower())}/statistics/", 21600
    )


async def earnings_event(symbol: str) -> Event | None:
    try:
        fields = await statistics(symbol)
        day = datetime.strptime(fields["earningsdate"], "%b %d, %Y").date()
        return Event(
            symbol=symbol,
            date=day.isoformat(),
            purpose="Estimated earnings · Stock Analysis",
        )
    except (KeyError, ValueError, httpx.HTTPError):
        return None


async def calendar(region: str) -> list[Event]:
    today = datetime.now(timezone.utc).date()
    if region == "IN":
        data = await cached(
            "https://www.nseindia.in/api/event-calendar?index=equities", 3600
        )
        events = [
            Event(
                symbol=e["symbol"] + ".NS",
                date=datetime.strptime(e["date"], "%d-%b-%Y").date().isoformat(),
                purpose=e["purpose"],
            )
            for e in data
            if e.get("date") and e.get("symbol")
        ]
        return sorted(
            [e for e in events if e.date >= today.isoformat()], key=lambda e: e.date
        )[:24]
    estimates = await asyncio.gather(*(earnings_event(s) for s in UNIVERSE["US"]))
    upcoming = [e for e in estimates if e and e.date >= today.isoformat()]
    if upcoming:
        return sorted(upcoming, key=lambda e: e.date)
    for i in range(1, 6):
        day = today + timedelta(days=i)
        if day.weekday() >= 5:
            continue
        raw = await cached(
            f"https://api.nasdaq.com/api/calendar/earnings?date={day}", 3600
        )
        rows = (raw.get("data") or {}).get("rows") or []
        if rows:
            return [
                Event(symbol=e["symbol"], date=str(day), purpose="Expected earnings")
                for e in rows[:24]
            ]
    return []


class Company(BaseModel):
    symbol: str
    name: str
    exchange: str
    industry: str
    sector: str


async def companies(term: str) -> list[Company]:
    result = await search(term)
    return [
        Company(
            symbol=q["symbol"],
            name=q.get("longname") or q.get("shortname") or q["symbol"],
            exchange=q.get("exchDisp") or q["exchange"],
            industry=q.get("industry") or "",
            sector=q.get("sector") or "",
        )
        for q in result.get("quotes", [])
        if q.get("quoteType") == "EQUITY"
        and q.get("exchange")
        in {"NMS", "NGM", "NCM", "NYQ", "ASE", "NSI", "BSE", "BTS"}
    ]


class Profile(Company):
    logo: str


async def profile(symbol: str) -> Profile | None:
    results = await companies(symbol)
    company = next((c for c in results if c.symbol == symbol), None)
    if company:
        return Profile(
            **company.model_dump(),
            logo=f"https://images.financialmodelingprep.com/symbol/{quote(symbol)}.png",
        )
    return None


RANGES = {
    "1d": "5m",
    "5d": "30m",
    "1mo": "1d",
    "3mo": "1d",
    "1y": "1d",
    "5y": "1wk",
    "max": "1mo",
}


class Bar(BaseModel):
    volume: int | None
    time: int
    open: float
    high: float
    low: float
    close: float


async def history(symbol: str, period: str = "1mo") -> list[Bar]:
    step = RANGES[period]
    raw = await cached(
        f"{YAHOO}/v8/finance/chart/{quote(symbol)}?range={period}&interval={step}"
    )
    series = raw["chart"]["result"][0]
    rows = series["indicators"]["quote"][0]
    data = {}
    for i, stamp in enumerate(series.get("timestamp", [])):
        values = {k: rows[k][i] for k in ("open", "high", "low", "close")}
        if all(values.values()):
            data[stamp] = Bar(
                time=stamp,
                volume=rows["volume"][i] if rows.get("volume") else None,
                **values,
            )
    return [data[t] for t in sorted(data)]


FIELDS = (
    "OrdinarySharesNumber",
    "NetIncome",
    "StockholdersEquity",
    "CashDividendsPaid",
    "OperatingRevenue",
    "TotalAssets",
    "TotalLiabilitiesNetMinorityInterest",
    "OperatingCashFlow",
    "FreeCashFlow",
    "OperatingIncome",
)


class Year(BaseModel):
    date: str
    currency: str
    values: dict[str, float]


async def reports(symbol: str) -> list[Year]:
    types = ",".join("annual" + name for name in FIELDS)
    end = (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
    stop = int(datetime.fromisoformat(end).replace(tzinfo=timezone.utc).timestamp())
    path = f"{YAHOO}/ws/fundamentals-timeseries/v1/finance/timeseries/{quote(symbol)}"
    raw = await cached(
        f"{path}?symbol={quote(symbol)}&type={types}&period1=1577836800&period2={stop}",
        21600,
    )
    years = {}
    for entry in raw["timeseries"]["result"] or []:
        key = entry["meta"]["type"][0]
        for item in entry.get(key, []):
            if not item or item.get("reportedValue", {}).get("raw") is None:
                continue
            day = item["asOfDate"]
            year = years.setdefault(day, Year(date=day, currency="", values={}))
            if key != "annualOrdinarySharesNumber":
                year.currency = item.get("currencyCode") or year.currency
            year.values[key[6:]] = item["reportedValue"]["raw"]
    return [years[d] for d in sorted(years, reverse=True)]


class Ownership(BaseModel):
    source: str
    date: str
    groups: dict[str, float]


async def ownership(symbol: str) -> Ownership | None:
    if symbol.endswith((".NS", ".BO")):
        ticker = quote(symbol.split(".")[0])
        rows = await cached(
            "https://www.nseindia.in/api/corporate-share-holdings-master?index=equities&symbol="
            + ticker,
            21600,
        )
        if not rows or rows[0]["symbol"] != symbol.split(".")[0]:
            return None
        item = rows[0]
        return Ownership(
            source="NSE",
            date=item["date"],
            groups={
                "Promoters": float(item["pr_and_prgrp"]),
                "Public": float(item["public_val"]),
                "Employee trusts": float(item.get("employeeTrusts") or 0),
            },
        )
    try:
        fields = await statistics(symbol)
        inst = float(fields["sharesInstitutions"].strip("%"))
        insider = float(fields["sharesInsiders"].strip("%"))
        groups = {"Institutions": inst, "Insiders": insider}
        if inst + insider <= 100:
            groups["Other"] = round(100 - inst - insider, 2)
        return Ownership(source="Stock Analysis", date="", groups=groups)
    except (KeyError, ValueError, httpx.HTTPError):
        pass
    raw = await cached(
        f"https://api.nasdaq.com/api/company/{symbol}/institutional-holdings?limit=5",
        21600,
    )
    info = raw["data"]["ownershipSummary"]
    percent = float(info["SharesOutstandingPCT"]["value"].strip("%"))
    groups = {"Institutions": percent}
    if 0 <= percent <= 100:
        groups["Other"] = round(100 - percent, 2)
    return Ownership(source="Nasdaq", date="", groups=groups)


class Band(BaseModel):
    percent: float | None


async def price_band(symbol: str) -> Band | None:
    import csv
    import io

    if not symbol.endswith(".NS"):
        return None
    raw = await cached(
        "https://nsearchives.nseindia.com/content/equities/sec_list.csv", 3600
    )
    for row in csv.DictReader(io.StringIO(raw)):
        if row["Symbol"] == symbol[:-3] and row["Series"] == "EQ":
            return Band(
                percent=None if row["Band"] == "No Band" else float(row["Band"])
            )
    return None
