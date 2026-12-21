import { lazy, Suspense, useState } from "react";
import { type Quote, type Paper, currency, limits } from "@/market";
import { useMarket } from "@/hooks/useMarket";
import { PriceChart } from "./PriceChart";

import { Ticket } from "./Paper";
import { Logo, Change, Empty, type Company, type PickStock } from "./common";
import { num, cash, short } from "./format";

const Research = lazy(() => import("./Research"));

export type Position = { shares: number; cost: number };
export type TrackerData = {
  watch: string[];
  positions: Record<string, Position>;
  paper: Paper | null;
  revision: number;
};
export type Save = (change: Partial<TrackerData>) => Promise<void>;
const examples: Record<string, number> = {
  AAPL: 192,
  MSFT: 408,
  NVDA: 125,
  "RELIANCE.NS": 1340,
  "TCS.NS": 3310,
  "INFY.BO": 1520,
};

export default function Stock({
  symbol,
  tracker,
  save,
  busy,
  choose,
  account,
  demo,
}: {
  symbol: string;
  tracker: TrackerData;
  save: Save;
  busy: boolean;
  choose: PickStock;
  account: Paper;
  demo: boolean;
}) {
  const path = encodeURIComponent(symbol),
    c = currency(symbol);
  const quote = useMarket<Quote>("quote/" + path, true, true);
  const profile = useMarket<Company>("profile/" + path).data;
  const band = useMarket<{ percent: number | null }>(
    "band/" + path,
    symbol.endsWith(".NS"),
  ).data;
  const q = quote.data,
    position = tracker.positions[symbol],
    watched = tracker.watch.includes(symbol);
  const bounds =
    band?.percent && q?.previous ? limits(q.previous, band.percent) : undefined;
  const [message, set] = useState("");
  const mark =
    q?.price ?? (demo && quote.isError ? examples[symbol] : undefined);
  return (
    <div className="split stockpage">
      <div className="stack">
        <section className="box">
          <div className="between wrap">
            <div className="stock">
              <Logo symbol={symbol} />
              <div>
                <h2>{profile?.name || q?.name || symbol}</h2>
                <small>
                  {[
                    symbol,
                    profile?.exchange,
                    profile?.sector,
                    profile?.industry,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
            </div>
            <button
              className="action"
              disabled={busy}
              onClick={() =>
                save({
                  watch: watched
                    ? tracker.watch.filter((x) => x !== symbol)
                    : [...tracker.watch, symbol],
                }).catch(() => {})
              }
            >
              {watched ? "Remove from watchlist" : "+ Watch"}
            </button>
          </div>
          {mark ? (
            <>
              <div className="row">
                <strong className="price">{cash(mark, c)}</strong>
                {q && <Change value={q.change} />}
              </div>
              <small>
                {q
                  ? "Delayed · " + new Date(q.at * 1000).toLocaleString()
                  : "Illustrative sample price · Feed unavailable"}
              </small>
            </>
          ) : (
            <Empty
              pending={quote.isPending}
              label="Quote unavailable. Check the ticker or try later."
            />
          )}
          {q && (
            <div className="metrics">
              {Object.entries({
                Open: num(q.opening),
                High: num(q.dayHigh),
                Low: num(q.dayLow),
                "Prev. close": num(q.previous),
                "52W high": num(q.high),
                "52W low": num(q.low),
                Volume: short(q.volume),
              }).map(([key, v]) => (
                <div key={key}>
                  <small>{key}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
          )}
          <small>
            {bounds
              ? "NSE circuit estimates · Lower " +
                num(bounds[0]) +
                " / Upper " +
                num(bounds[1]) +
                " (" +
                band?.percent +
                "% of previous close)"
              : band?.percent === null
                ? "NSE · No fixed circuit band"
                : symbol.endsWith(".NS")
                  ? "NSE fixed band unavailable"
                  : c === "USD"
                    ? "US stocks use dynamic trading pauses"
                    : "BSE circuit data unavailable"}
          </small>
        </section>
        <PriceChart symbol={symbol} />
        <details className="box" open={!!position}>
          <summary>Manual holding · Separate from paper trades</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              try {
                await save({
                  positions: {
                    ...tracker.positions,
                    [symbol]: {
                      shares: Number(form.get("shares")),
                      cost: Number(form.get("cost")),
                    },
                  },
                });
                set("Holding saved");
              } catch {
                set("Save failed");
              }
            }}
          >
            <div className="two">
              <label>
                Shares
                <input
                  name="shares"
                  type="number"
                  min="1"
                  max="10000000"
                  required
                  defaultValue={position?.shares}
                />
              </label>
              <label>
                Average cost ({c})
                <input
                  name="cost"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max="100000000"
                  required
                  defaultValue={position?.cost}
                />
              </label>
            </div>
            <div className="row">
              <button disabled={busy} className="action">
                Save holding
              </button>
              {position && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const positions = { ...tracker.positions };
                    delete positions[symbol];
                    save({ positions })
                      .then(() => set("Removed"))
                      .catch(() => {});
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            {position && mark && (
              <p>
                Unrealized gain/loss{" "}
                {cash((mark - position.cost) * position.shares, c)}
              </p>
            )}
            <small>{message}</small>
          </form>
        </details>
        <Suspense fallback={<p>Loading research…</p>}>
          <Research
            symbol={symbol}
            q={q}
            sector={profile?.sector}
            choose={choose}
          />
        </Suspense>
      </div>
      <aside>
        {mark ? (
          <Ticket
            symbol={symbol}
            mark={mark}
            band={bounds}
            account={account}
            busy={busy}
            save={(paper) => save({ paper })}
          />
        ) : (
          <section className="box">Trading requires a quote.</section>
        )}
      </aside>
    </div>
  );
}
