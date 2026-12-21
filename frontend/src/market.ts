export type Quote = {
  previous: number | null;
  opening: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  symbol: string;
  name: string;
  currency: string;
  price: number;
  change: number;
  at: number;
  trace: number[];
  volume: number | null;
  high: number | null;
  low: number | null;
  sector: string;
  start: number;
  end: number;
};

export function movers(rows: Quote[], up: boolean) {
  const sign = up ? 1 : -1;
  return rows
    .filter((q) => sign * q.change > 0)
    .sort((a, b) => sign * (b.change - a.change));
}

export const active = (rows: Quote[]) =>
  rows.filter((q) => q.volume != null).sort((a, b) => b.volume! - a.volume!);

export const trending = (rows: Quote[]) =>
  [...rows].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

export function extremes(rows: Quote[], side: "high" | "low") {
  const distance = (q: Quote) => Math.abs(q.price / q[side]! - 1);
  return rows.filter((q) => q[side]).sort((a, b) => distance(a) - distance(b));
}

export function sectors(rows: Quote[]) {
  return [...new Set(rows.map((q) => q.sector))]
    .map((name) => {
      const group = rows.filter((q) => q.sector === name);
      return {
        name,
        change: group.reduce((sum, q) => sum + q.change, 0) / group.length,
      };
    })
    .sort((a, b) => b.change - a.change);
}

export const heat = (x: number) =>
  x === 0
    ? "#334155"
    : `rgba(${x > 0 ? "16,185,129" : "244,63,94"},${Math.min(0.82, 0.14 + Math.abs(x) * 0.14)})`;

export const isOpen = (q: Quote, now = Date.now()) =>
  now >= q.start * 1000 && now < q.end * 1000;

export const visit = (prev: string[], symbol: string) =>
  [symbol, ...prev.filter((x) => x !== symbol)].slice(0, 8);
export type Bar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};
export const candles = (rows: Bar[]) =>
  rows.map(({ time, open, high, low, close }) => ({
    time,
    open,
    high,
    low,
    close,
  }));

export const points = (rows: Bar[]) =>
  rows.map(({ time, close }) => ({ time, value: close }));

export const volumes = (rows: (Bar & { volume: number | null })[]) =>
  rows.map((b) => ({
    time: b.time,
    value: b.volume ?? 0,
    color: b.close >= b.open ? "#259e8570" : "#e3647070",
  }));

export type Year = {
  date: string;
  currency: string;
  values: Record<string, number>;
};
export const cap = (price: number, y: Year) =>
  price * y.values.OrdinarySharesNumber;

export function ratios(price: number, y: Year) {
  const v = y.values,
    size = cap(price, y);
  const eps = v.NetIncome / v.OrdinarySharesNumber;
  return {
    eps,
    pe: eps > 0 ? price / eps : NaN,
    roe: (v.NetIncome / v.StockholdersEquity) * 100,
    pb: size / v.StockholdersEquity,
  };
}

export const dividend = (price: number, y: Year) =>
  (Math.abs(y.values.CashDividendsPaid) / cap(price, y)) * 100;

export const earnings = (years: Year[]) =>
  [...years]
    .reverse()
    .map((y) => ({
      date: y.date.slice(0, 4),
      Revenue: y.values.OperatingRevenue,
      Profit: y.values.NetIncome,
    }));

export const statement = {
  OperatingRevenue: "Operating revenue",
  OperatingIncome: "Operating income",
  NetIncome: "Net income",
  TotalAssets: "Total assets",
  TotalLiabilitiesNetMinorityInterest: "Liabilities ex. minority interest",
  StockholdersEquity: "Shareholders’ equity",
  OperatingCashFlow: "Operating cash flow",
  FreeCashFlow: "Free cash flow",
  CashDividendsPaid: "Dividends paid",
};

export function peers(rows: Quote[], symbol: string, sector?: string) {
  const match = rows.find((q) => q.symbol === symbol)?.sector || sector;
  return rows.filter((q) => q.symbol !== symbol && q.sector === match);
}

export const sma = (p: number[], n = 20) =>
  p.map((_, i) =>
    i + 1 < n ? NaN : p.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n,
  );

export function ema(p: number[], n = 20) {
  let prev = 0,
    count = 0;
  return p.map((x) => {
    if (!Number.isFinite(x)) return NaN;
    count++;
    if (count <= n) {
      prev += x / n;
      return count === n ? prev : NaN;
    }
    prev += ((x - prev) * 2) / (n + 1);
    return prev;
  });
}

export function macd(p: number[]) {
  const slow = ema(p, 26),
    line = ema(p, 12).map((v, i) => v - slow[i]);
  return { line, signal: ema(line, 9) };
}

export function rsi(p: number[], n = 14) {
  let gain = 0,
    loss = 0;
  return p.map((x, i) => {
    if (!i) return NaN;
    const d = x - p[i - 1],
      weight = i <= n ? 1 : (n - 1) / n;
    gain = gain * weight + Math.max(d, 0) / n;
    loss = loss * weight + Math.max(-d, 0) / n;
    return i < n ? NaN : gain + loss === 0 ? 50 : (100 * gain) / (gain + loss);
  });
}

export function screen(
  rows: Quote[],
  sector: string,
  min: string,
  max: string,
  move: string,
  volume: string,
) {
  return rows.filter(
    (q) =>
      (!sector || q.sector === sector) &&
      (!min || q.price >= +min) &&
      (!max || q.price <= +max) &&
      (!move || q.change >= +move) &&
      (!volume || (q.volume ?? 0) >= +volume),
  );
}

export const levels = (rows: Bar[]) => ({
  support: Math.min(...rows.slice(-20).map((x) => x.low)),
  resistance: Math.max(...rows.slice(-20).map((x) => x.high)),
});

export function limits(prev: number, pct: number) {
  return [prev * (1 - pct / 100), prev * (1 + pct / 100)];
}

export type Currency = "USD" | "INR";
export type Fill = {
  side: "Buy" | "Sell" | "Deposit";
  symbol: string;
  qty: number;
  price: number;
  currency: Currency;
  time: number;
  gain: number;
};
export type Paper = {
  cash: Record<Currency, number>;
  holdings: Record<string, { qty: number; basis: number }>;
  orders: Fill[];
};
export const wallet = (): Paper => ({
  cash: { USD: 0, INR: 0 },
  holdings: {},
  orders: [],
});
export const currency = (symbol: string): Currency =>
  /\.(NS|BO)$/.test(symbol) ? "INR" : "USD";
export function deposit(account: Paper, c: Currency, amount: number): Paper {
  const price = Math.round(amount * 100);
  if (
    !Number.isSafeInteger(price) ||
    price < 1 ||
    account.cash[c] + price > 1e12
  )
    throw Error("Enter a positive amount within the account limit.");
  return {
    ...account,
    cash: { ...account.cash, [c]: account.cash[c] + price },
    orders: [
      {
        side: "Deposit",
        symbol: "",
        currency: c,
        qty: 1,
        price,
        time: Date.now(),
        gain: 0,
      },
      ...account.orders.slice(0, 199),
    ],
  };
}

export function trade(
  account: Paper,
  symbol: string,
  side: "Buy" | "Sell",
  qty: number,
  price: number,
): Paper {
  const c = currency(symbol),
    sign = side === "Buy" ? 1 : -1;
  if (
    !Number.isSafeInteger(qty) ||
    qty < 1 ||
    !Number.isSafeInteger(price) ||
    price < 1 ||
    !Number.isSafeInteger(qty * price)
  )
    throw Error("Use a positive whole quantity and a valid quote.");
  const holdings = { ...account.holdings },
    old = holdings[symbol] ?? { qty: 0, basis: 0 };
  const total = qty * price,
    balance = account.cash[c] - sign * total;
  if (balance < 0) throw Error("Insufficient paper money. Add funds first.");
  if (qty > old.qty && side === "Sell")
    throw Error("You cannot sell more shares than you own.");
  const basis =
    side === "Buy" ? total : Math.round((old.basis * qty) / old.qty);
  const left = old.qty + sign * qty;
  if (left) holdings[symbol] = { qty: left, basis: old.basis + sign * basis };
  else delete holdings[symbol];
  return {
    cash: { ...account.cash, [c]: balance },
    holdings,
    orders: [
      {
        symbol,
        side,
        price,
        qty,
        currency: c,
        time: Date.now(),
        gain: side === "Buy" ? 0 : total - basis,
      },
      ...account.orders.slice(0, 199),
    ],
  };
}

export function book(mark: number, tick: number, band?: number[]) {
  const mid = Math.round(mark * 100),
    step = Math.max(1, Math.round(mid * 0.0002));
  const side = (dir: number) =>
    Array.from({ length: 5 }, (_, i) => ({
      price: mid + dir * (i + 1) * step,
      qty:
        10 +
        Math.abs(Math.floor(497 * Math.sin((tick + i * 7 + dir * 3) * 13.17))),
    })).filter(
      (x) =>
        x.price > 0 &&
        (!band ||
          (x.price >= Math.ceil(band[0] * 100) &&
            x.price <= Math.floor(band[1] * 100))),
    );
  return { bids: side(-1), asks: side(1) };
}

export function execution(
  depth: ReturnType<typeof book>,
  side: "Buy" | "Sell",
  qty: number,
) {
  let left = qty,
    total = 0;
  for (const level of side === "Buy" ? depth.asks : depth.bids) {
    const n = Math.min(left, level.qty);
    total += n * level.price;
    left -= n;
  }
  if (left || qty <= 0 || !Number.isInteger(qty)) return 0;
  return Math.round(total / qty);
}
