import { useState, useEffect } from "react";
import {
  book,
  currency,
  deposit,
  trade,
  execution,
  type Paper,
  type Currency,
} from "@/market";
import { type PickStock } from "./common";
import { cash } from "./format";

type Props = {
  account: Paper;
  save: (paper: Paper) => Promise<void>;
  busy: boolean;
};
function Funds({ account, save, busy, c }: { c: Currency } & Props) {
  const [message, set] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        try {
          await save(
            deposit(account, c, Number(new FormData(form).get("amount"))),
          );
          set("Virtual funds added");
          form.reset();
        } catch (err) {
          set((err as Error).message);
        }
      }}
    >
      <div className="between">
        <small>{c} paper cash</small>
        <strong>{cash(account.cash[c] / 100, c)}</strong>
      </div>
      <div className="row">
        <input
          type="number"
          name="amount"
          min="0.01"
          step="0.01"
          aria-label={"Add " + c}
          placeholder="Amount"
          required
          onChange={() => set("")}
        />
        <button className="action" disabled={busy}>
          Add funds
        </button>
      </div>
      {message && <small role="status">{message}</small>}
    </form>
  );
}

export function Wallet({ choose, ...props }: Props & { choose: PickStock }) {
  const { account } = props;
  return (
    <>
      <div className="two">
        {(["INR", "USD"] as const).map((c) => (
          <section key={c} className="box">
            <Funds {...props} c={c} />
          </section>
        ))}
      </div>
      <section className="box">
        <h2>Paper holdings</h2>
        {!Object.keys(account.holdings).length && (
          <p className="empty">Open a stock and place a paper buy to start.</p>
        )}
        {Object.entries(account.holdings).map(([symbol, lot]) => (
          <button
            className="between peer"
            key={symbol}
            onClick={() => choose(symbol)}
          >
            <b>{symbol}</b>
            {lot.qty} {lot.qty === 1 ? "share" : "shares"}
            <small>
              Avg {cash(lot.basis / lot.qty / 100, currency(symbol))}
            </small>
          </button>
        ))}
      </section>
      <section className="box">
        <h2>Order history</h2>
        <small>Latest 200 simulated fills and virtual deposits</small>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Time",
                  "Action",
                  "Symbol",
                  "Shares",
                  "Fill price",
                  "Total",
                  "Realized P/L",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {account.orders.map((o, i) => (
                <tr key={i}>
                  <td>{new Date(o.time).toLocaleString()}</td>
                  <td className={o.side === "Sell" ? "fall" : "rise"}>
                    {o.side}
                  </td>
                  <td>
                    <button onClick={() => choose(o.symbol)}>{o.symbol}</button>
                  </td>
                  <td>{o.symbol ? o.qty : "—"}</td>
                  <td>{o.symbol ? cash(o.price / 100, o.currency) : "—"}</td>
                  <td>{cash((o.qty * o.price) / 100, o.currency)}</td>
                  <td>
                    {o.side === "Sell" ? cash(o.gain / 100, o.currency) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
export function Ticket({
  symbol,
  mark,
  band,
  ...props
}: Props & { symbol: string; mark: number; band?: number[] }) {
  const { account, busy, save } = props;
  const c = currency(symbol),
    lot = account.holdings[symbol];
  const [side, setSide] = useState<"Buy" | "Sell">("Buy"),
    [quantity, setQty] = useState("1");
  const [tick, setTick] = useState(0),
    [msg, set] = useState("");
  const [review, confirm] = useState<{ price: number; time: number } | null>(
    null,
  );
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 2000);
    return () => clearInterval(id);
  }, []);
  const depth = book(mark, tick, band),
    qty = Number(quantity),
    price = execution(depth, side, qty);
  const value = (n: number) => cash(n / 100, c);
  const error = !price
    ? "Enter whole shares within available depth"
    : side === "Sell" && qty > (lot?.qty ?? 0)
      ? "You cannot sell more shares than you own."
      : side === "Buy" && price * qty > account.cash[c]
        ? "Insufficient paper money. Add funds first."
        : "";
  return (
    <section className="box ticket">
      <div className="between">
        <h2>Paper trading</h2>
        <span className="tag">Simulation</span>
      </div>
      <Funds {...props} c={c} />
      <div className="sides">
        {(["Buy", "Sell"] as const).map((s) => (
          <button
            key={s}
            className={s === side ? (s === "Buy" ? "buy" : "sell") : ""}
            onClick={() => {
              setSide(s);
              confirm(null);
              set("");
            }}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="between">
        <label htmlFor="qty">Shares</label>
        <small>{lot?.qty ?? 0} held</small>
      </div>
      <input
        type="number"
        min="1"
        step="1"
        id="qty"
        value={quantity}
        onChange={(e) => {
          setQty(e.target.value);
          set("");
          confirm(null);
        }}
      />
      <div className="between">
        <small>Average fill</small>
        {price ? value(price) : "—"}
      </div>
      <div className="between">
        <small>Order total</small>
        <b>{price ? value(qty * price) : "—"}</b>
      </div>
      {lot && (
        <div className="between">
          <small>Unrealized P/L</small>
          {cash(mark * lot.qty - lot.basis / 100, c)}
        </div>
      )}
      {review ? (
        <>
          <p>
            Confirm {side.toLowerCase()} of {qty} {symbol} at{" "}
            {value(review.price)} per share?
          </p>
          <div className="row">
            <button
              className="action"
              disabled={busy}
              onClick={async () => {
                if (
                  Date.now() - review.time > 15000 ||
                  price !== review.price
                ) {
                  confirm(null);
                  set("Quote changed or expired. Review again.");
                  return;
                }
                try {
                  await save(trade(account, symbol, side, qty, price));
                  set(
                    "Filled · " +
                      side +
                      " " +
                      qty +
                      " " +
                      symbol +
                      " at " +
                      value(price),
                  );
                  setTick((t) => t + 1);
                } catch (err) {
                  set((err as Error).message);
                } finally {
                  confirm(null);
                }
              }}
            >
              Confirm {side.toLowerCase()}
            </button>
            <button onClick={() => confirm(null)}>Cancel</button>
          </div>
        </>
      ) : (
        <button
          className={"full " + (side === "Buy" ? "buy" : "sell")}
          disabled={!!error || busy}
          onClick={() => {
            confirm({ price, time: Date.now() });
            set("");
          }}
        >
          Review {side.toLowerCase()}
        </button>
      )}
      <small role="status">
        {msg || error || "Virtual money only. No brokerage orders."}
      </small>
      <h3>Order book</h3>
      <small>Simulated depth · Updates every 2s around the delayed quote</small>
      <div className="two">
        {(["bids", "asks"] as const).map((key) => (
          <div key={key}>
            <div className="between">
              <small>{key === "bids" ? "Bid" : "Ask"}</small>
              <small>Qty</small>
            </div>
            {depth[key].map((level) => (
              <div
                key={level.price}
                className={
                  "between level " + (key === "bids" ? "rise" : "fall")
                }
                style={{ backgroundSize: level.qty / 5.1 + "% 100%" }}
              >
                <span>{value(level.price)}</span>
                {level.qty}
              </div>
            ))}
          </div>
        ))}
      </div>
      <small>
        Market orders use available depth and a rounded average fill. No partial
        fills or fees.
      </small>
    </section>
  );
}
