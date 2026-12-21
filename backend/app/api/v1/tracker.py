"""Personal watchlists and one month of daily closing prices."""

from datetime import datetime, timezone
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import JSON, ForeignKey
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, get_db
from app.core.security import get_current_user

router = APIRouter()
Symbol = Annotated[
    str, StringConstraints(pattern=r"^[A-Z][A-Z0-9&-]{0,19}(\.(NS|BO))?$")
]


class Position(BaseModel):
    shares: int = Field(gt=0, le=10000000)
    cost: float = Field(gt=0, le=100000000)


class Cash(BaseModel):
    INR: int = Field(ge=0)
    USD: int = Field(ge=0)


class Lot(BaseModel):
    qty: int = Field(gt=0)
    basis: int = Field(gt=0)


class Fill(BaseModel):
    side: Literal["Buy", "Sell", "Deposit"]
    symbol: str = Field(max_length=24)
    qty: int = Field(gt=0)
    price: int = Field(gt=0)
    currency: Literal["USD", "INR"]
    time: int
    gain: int


class Paper(BaseModel):
    """Personal simulation snapshot. Never used for external settlement."""

    cash: Cash
    holdings: dict[Symbol, Lot] = Field(max_length=100)
    orders: list[Fill] = Field(max_length=200)


class Tracker(BaseModel):
    paper: Paper | None = None
    revision: int = Field(default=0, ge=0)
    watch: list[Symbol] = Field(default_factory=list, max_length=100)
    positions: dict[Symbol, Position] = Field(default_factory=dict, max_length=100)


class SavedTracker(Base):
    __tablename__ = "saved_trackers"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    data: Mapped[dict] = mapped_column(JSON)


@router.get("/tracker")
async def read_tracker(
    user: int = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> Tracker:
    row = await db.get(SavedTracker, user)
    return Tracker(**row.data) if row else Tracker()


@router.put("/tracker")
async def save_tracker(
    data: Tracker,
    user: int = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Tracker:
    from sqlalchemy import select

    from app.models.user import User

    # Serialize updates even before the first saved_trackers row exists.
    await db.execute(select(User.id).where(User.id == user).with_for_update())
    current = await db.get(SavedTracker, user)
    if data.revision != (current.data.get("revision", 0) if current else 0):
        raise HTTPException(
            409, "Tracker changed in another tab. Reload before retrying."
        )
    data.revision += 1
    await db.merge(SavedTracker(user_id=user, data=data.model_dump()))
    await db.commit()
    return data


class Close(BaseModel):
    date: str
    price: float = Field(gt=0, allow_inf_nan=False)


@router.get("/prices/{symbol}")
async def prices(symbol: Symbol) -> list[Close]:
    currency = "INR" if symbol.endswith((".NS", ".BO")) else "USD"
    try:
        async with httpx.AsyncClient(timeout=6) as client:
            response = await client.get(
                f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
                params={"range": "1mo", "interval": "1d"},
                headers={"User-Agent": "Mozilla/5.0 StockIQ"},
            )
        if response.status_code == 404:
            raise HTTPException(404, "Symbol not found")
        response.raise_for_status()
        series = response.json()["chart"]["result"][0]
        if series["meta"]["currency"] != currency:
            raise HTTPException(404, "Unsupported currency")
        points = [
            Close(
                date=datetime.fromtimestamp(ts, timezone.utc).date().isoformat(),
                price=value,
            )
            for ts, value in zip(
                series["timestamp"], series["indicators"]["quote"][0]["close"]
            )
            if value is not None
        ]
        if not points:
            raise ValueError("No prices")
        return points
    except (
        httpx.HTTPError,
        KeyError,
        TypeError,
        IndexError,
        ValueError,
        OverflowError,
    ) as exc:
        raise HTTPException(503, "Market data unavailable") from exc
