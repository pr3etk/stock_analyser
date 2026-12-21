import test from "node:test";
import assert from "node:assert/strict";
import * as m from "../src/market.ts";
const a = {
  symbol: "AAPL",
  sector: "Tech",
  price: 100,
  change: 3,
  volume: 60,
  high: 102,
  low: 60,
  start: 30,
  end: 60,
};
const b = { ...a, symbol: "MSFT", price: 40, change: -1, volume: 900, low: 40 };
const c = {
  ...a,
  symbol: "JPM",
  sector: "Finance",
  change: 5,
  volume: null,
  high: null,
};
const rows = [a, b, c];
test("02 daily movers", () => {
  assert.deepEqual(m.movers(rows, true), [c, a]);
  assert.deepEqual(m.movers(rows, false), [b]);
});
test("03 active volume", () => {
  assert.deepEqual(m.active(rows), [b, a]);
});
test("04 trending by absolute daily move", () => {
  assert.deepEqual(
    m.trending([a, { ...b, change: -9 }]).map((x) => x.symbol),
    ["MSFT", "AAPL"],
  );
});
test("05 nearest annual extremes", () => {
  assert.deepEqual(m.extremes(rows, "high"), [a, b]);
  assert.equal(m.extremes(rows, "low")[0], b);
});
test("06 equal weighted sectors", () => {
  assert.deepEqual(m.sectors(rows), [
    { name: "Finance", change: 5 },
    { name: "Tech", change: 1 },
  ]);
});
test("07 heatmap intensity", () => {
  assert.notEqual(m.heat(-2), m.heat(2));
  assert.equal(m.heat(100), m.heat(5));
  assert.notEqual(m.heat(1), m.heat(2));
});
test("08 regular session boundaries", () => {
  assert(!m.isOpen(a, 29999));
  assert(m.isOpen(a, 30000));
  assert(!m.isOpen(a, 60000));
});
test("09 recent symbols deduplicated", () => {
  assert.deepEqual(m.visit(["MSFT", "AAPL"], "AAPL"), ["AAPL", "MSFT"]);
  assert.equal(m.visit(Array(12).fill("X"), "AAPL").length, 8);
});
const bars = [
  { time: 123, open: 14, high: 18, low: 13, close: 17, volume: 100 },
  { time: 223, open: 17, high: 19, low: 11, close: 12, volume: 102 },
];
test("16 candle", () => assert.equal(m.candles(bars)[0].open, 14));
test("17 line and area points", () => {
  assert.deepEqual(
    m.points(bars).map((b) => b.value),
    [17, 12],
  );
});
test("19 volume histogram", () => {
  assert.equal(m.volumes(bars)[1].value, 102);
  assert.notEqual(m.volumes(bars)[0].color, m.volumes(bars)[1].color);
});
test("21 estimated cap", () => {
  assert.equal(m.cap(10, { values: { OrdinarySharesNumber: 20 } }), 200);
});
test("22 annual valuation multiples", () => {
  const y = {
    values: {
      NetIncome: 20,
      StockholdersEquity: 100,
      OrdinarySharesNumber: 10,
    },
  };
  assert.deepEqual(m.ratios(12, y), { eps: 2, pe: 6, roe: 20, pb: 1.2 });
  y.values.NetIncome = -10;
  assert(Number.isNaN(m.ratios(12, y).pe));
});
test("23 annual dividend yield", () => {
  assert.equal(
    m.dividend(10, {
      values: { CashDividendsPaid: -2, OrdinarySharesNumber: 10 },
    }),
    2,
  );
});
test("24 revenue and profit history", () => {
  assert.deepEqual(
    m.earnings([
      { date: "2025-01-01", values: { OperatingRevenue: 30, NetIncome: 4 } },
    ]),
    [{ date: "2025", Revenue: 30, Profit: 4 }],
  );
});
test("25 statement fields", () => {
  assert.equal(Object.keys(m.statement).length, 9);
  assert.equal(m.statement.TotalAssets, "Total assets");
});
test("27 same sector peers", () => {
  assert.deepEqual(m.peers(rows, "AAPL"), [b]);
});
test("29 SMA 20", () => {
  assert.equal(m.sma([1, 2, 3], 3)[2], 2);
});
test("29 EMA 20", () => {
  assert.equal(m.ema([1, 2, 3, 4], 3)[3], 3);
});
test("29 MACD and signal", () => {
  const x = m.macd(Array.from({ length: 42 }, (_, i) => i));
  assert(Math.abs(x.signal.at(-1) - 7) < 1e-8);
  assert(Number.isNaN(x.signal[31]));
});
test("29 Wilder RSI", () => {
  assert.equal(m.rsi([1, 2, 3], 2)[2], 100);
  assert.equal(m.rsi([3, 2, 1], 2)[2], 0);
  assert.equal(m.rsi([2, 2, 2], 2)[2], 50);
});
test("30 screener filters", () => {
  assert.deepEqual(m.screen(rows, "Tech", "35", "80", "-2", "90"), [b]);
});
test("31 support resistance", () => {
  assert.deepEqual(m.levels(bars), { support: 11, resistance: 19 });
});
test("32 fixed NSE bands", () => {
  assert.deepEqual(m.limits(100, 5), [95, 105]);
});
test("33 virtual deposits", () => {
  const w = m.deposit(m.wallet(), "INR", 100);
  assert.equal(w.cash.INR, 10000);
  assert.equal(w.cash.USD, 0);
  assert.throws(() => m.deposit(w, "USD", -1));
});
test("33 paper buy sell and realized gains", () => {
  const w = m.deposit(m.wallet(), "USD", 100);
  const b = m.trade(w, "AAPL", "Buy", 2, 1500);
  assert.equal(b.cash.USD, 7000);
  assert.throws(() => m.trade(b, "TCS.NS", "Buy", 1, 5));
  assert.throws(() => m.trade(b, "AAPL", "Sell", 3, 2000));
  assert.throws(() => m.trade(b, "AAPL", "Buy", -2, 2000));
  const s = m.trade(b, "AAPL", "Sell", 1, 2000);
  assert.equal(s.cash.USD, 9000);
  assert.equal(s.holdings.AAPL.basis, 1500);
  assert.equal(s.orders[0].gain, 500);
  assert.equal(m.trade(s, "AAPL", "Sell", 1, 1500).holdings.AAPL, undefined);
});
test("55 moving paper book", () => {
  assert.notDeepEqual(m.book(100, 1), m.book(100, 2));
  assert(m.book(100, 1, [95, 100]).asks.length === 0);
});
test("56 five levels and volume weighted execution", () => {
  const d = m.book(100, 0);
  assert.equal(d.bids.length, 5);
  assert.equal(d.asks.length, 5);
  for (let i = 1; i < 5; i++) {
    assert(d.bids[i - 1].price > d.bids[i].price);
    assert(d.asks[i - 1].price < d.asks[i].price);
  }
  assert.equal(m.execution(d, "Buy", 1), d.asks[0].price);
  assert.equal(m.execution(d, "Sell", 1), d.bids[0].price);
  assert.equal(m.execution(d, "Buy", 99999), 0);
});
