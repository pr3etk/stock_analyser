import { useState } from "react";
import type { Quote } from "@/market";
import { useMarket } from "@/hooks/useMarket";
export type PickStock = (symbol: string) => void;
export type Company = {
  symbol: string;
  name: string;
  industry: string;
  sector: string;
  exchange: string;
  logo?: string;
};
import { num, short, cash } from "./format";
import { apiClient } from "@/api/client";
export function Change({ value }: { value: number }) {
  return (
    <span className={value >= 0 ? "rise" : "fall"}>
      {value > 0 ? "+" : ""}
      {num(value)}%
    </span>
  );
}
export function Logo({ symbol }: { symbol: string }) {
  const [attempt, fail] = useState(0);
  return (
    <span className="mark">
      {attempt > 1 ? (
        symbol.charAt(0)
      ) : (
        <img
          loading="lazy"
          alt=""
          src={
            attempt
              ? apiClient.defaults.baseURL +
                "/market/logo/" +
                encodeURIComponent(symbol)
              : "https://images.financialmodelingprep.com/symbol/" +
                encodeURIComponent(symbol) +
                ".png"
          }
          onError={() => fail(attempt + 1)}
        />
      )}
    </span>
  );
}
export function Spark({ row }: { row: Quote }) {
  const min = Math.min(...row.trace),
    span = Math.max(...row.trace) - min || 1;
  return (
    <svg
      className={row.change >= 0 ? "rise" : "fall"}
      width="80"
      height="30"
      viewBox="0 0 80 30"
      aria-hidden
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        points={row.trace
          .map(
            (p, i) =>
              (i * 79) / Math.max(row.trace.length - 1, 1) +
              "," +
              (28 - (26 * (p - min)) / span),
          )
          .join(" ")}
      />
    </svg>
  );
}
export function Tabs({
  items,
  value,
  set,
}: {
  items: string[];
  value: string;
  set: (x: string) => void;
}) {
  return (
    <div className="tabs">
      {items.map((t) => (
        <button key={t} aria-pressed={value === t} onClick={() => set(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}
export function Empty({
  pending,
  label = "Data unavailable",
}: {
  pending: boolean;
  label?: string;
}) {
  return (
    <p role="status" className="empty">
      {pending ? "Loading…" : label}
    </p>
  );
}
type Article = { title: string; url: string; time: number; publisher: string };
export function News({ term = "markets" }: { term?: string }) {
  const stories = useMarket<Article[]>("news?term=" + encodeURIComponent(term));
  return (
    <section className="box">
      <h2>{term === "markets" ? "Market news" : term + " news"}</h2>
      {stories.data?.length ? (
        stories.data.slice(0, 6).map((a) => (
          <a
            className="story"
            key={a.url}
            href={a.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <small>
              {a.publisher} · {new Date(a.time * 1000).toLocaleDateString()}
            </small>
            {a.title} ↗
          </a>
        ))
      ) : (
        <Empty pending={stories.isPending} label="No headlines available" />
      )}
    </section>
  );
}
export function StockRows({
  rows,
  choose,
  stat,
}: {
  rows: Quote[];
  choose: PickStock;
  stat?: "high" | "low" | "volume";
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Stock</th>
            <th>1M</th>
            <th>Price</th>
            <th>Day</th>
            <th>
              {stat === "high"
                ? "52W high"
                : stat === "low"
                  ? "52W low"
                  : "Volume"}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((q) => (
            <tr key={q.symbol}>
              <td>
                <button className="stock" onClick={() => choose(q.symbol)}>
                  <Logo symbol={q.symbol} />
                  <span>
                    {q.symbol}
                    <small>{q.name}</small>
                  </span>
                </button>
              </td>
              <td>
                <Spark row={q} />
              </td>
              <td>{cash(q.price, q.currency)}</td>
              <td>
                <Change value={q.change} />
              </td>
              <td>
                {stat && stat !== "volume" ? num(q[stat]) : short(q.volume)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
