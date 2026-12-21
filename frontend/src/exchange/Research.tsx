import { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  cap,
  ratios,
  dividend,
  earnings,
  statement,
  peers,
  currency,
  type Quote,
  type Year,
} from "@/market";
import { useMarket } from "@/hooks/useMarket";
import { Change, Empty, News, type PickStock } from "./common";
import { num, cash, short } from "./format";

type Ownership = {
  source: string;
  date: string;
  groups: Record<string, number>;
};

export default function Research({
  symbol,
  q,
  sector,
  choose,
}: {
  symbol: string;
  q?: Quote;
  sector?: string;
  choose: PickStock;
}) {
  const path = encodeURIComponent(symbol);
  const reports = useMarket<Year[]>("reports/" + path);
  const share = useMarket<Ownership | null>("ownership/" + path);
  const data = reports.data ?? [],
    y = data[0],
    c = currency(symbol);
  const price = q?.price ?? NaN;
  const v = y ? ratios(price, y) : null;
  const pct = (x: number) => (Number.isFinite(x) ? num(x) + "%" : "—");
  const own = share.data;
  const stocks = useMarket<Quote[]>(
    "stocks/" + (c === "USD" ? "US" : "IN"),
    true,
    true,
  );
  const [term, compare] = useState("");
  const other = useMarket<Quote>("quote/" + encodeURIComponent(term), !!term);
  const list = peers(stocks.data ?? [], symbol, sector);
  const comparison = [q, other.data, ...list].filter(
    (s, i, a): s is Quote =>
      !!s && a.findIndex((x) => x?.symbol === s.symbol) === i,
  );
  return (
    <>
      <section className="box">
        <h2>Fundamentals</h2>
        {y && v ? (
          <>
            <small>
              Estimates using fiscal year ending {y.date} · {y.currency}
            </small>
            <div className="metrics">
              {Object.entries({
                "Market cap": short(cap(price, y)),
                "P/E": y.currency === c ? num(v.pe) : "—",
                EPS: num(v.eps),
                ROE: pct(v.roe),
                "P/B": y.currency === c ? num(v.pb) : "—",
                "Dividend yield":
                  y.currency === c ? pct(dividend(price, y)) : "—",
              }).map(([k, val]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{val}</strong>
                </div>
              ))}
            </div>
            <small>
              Market cap uses latest price in {c} and year-end shares. EPS uses
              net income per year-end share. ROE uses closing equity. Yield uses
              annual cash dividends. Missing values appear as —.
            </small>
            <h3>Revenue and profit · {y.currency}</h3>
            <small>
              <span className="rise">■ Operating revenue</span>
              <span style={{ color: "#ac9bff" }}>■ Net income</span>
            </small>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={earnings(data)}>
                <XAxis dataKey="date" />
                <YAxis tickFormatter={short} />
                <Tooltip
                  contentStyle={{ background: "#111a29" }}
                  formatter={(n) => short(Number(n))}
                />
                <Bar dataKey="Revenue" fill="#39cba6" />
                <Bar dataKey="Profit" fill="#ac9bff" />
              </BarChart>
            </ResponsiveContainer>
            <details>
              <summary>Financial statements & balance sheet</summary>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Fiscal year</th>
                      {data.map((d) => (
                        <th key={d.date}>{d.date}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(statement).map(([key, label]) => (
                      <tr key={key}>
                        <td>{label}</td>
                        {data.map((d) => (
                          <td
                            key={d.date}
                            title={String(d.values[key] ?? "Unavailable")}
                          >
                            {short(d.values[key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <Empty
            pending={reports.isPending}
            label="No annual reports available"
          />
        )}
      </section>
      <section className="box">
        <h2>Ownership</h2>
        {own ? (
          <>
            <small>
              {own.source} · {own.date || "Reported holdings"}
            </small>
            {Object.entries(own.groups).map(([name, value]) => (
              <div className="group" key={name}>
                <div className="between">
                  {name}
                  <b>{pct(value)}</b>
                </div>
                <div className="track">
                  <i
                    style={{
                      width: Math.min(100, value) + "%",
                      background: "var(--up)",
                    }}
                  />
                </div>
              </div>
            ))}
          </>
        ) : (
          <Empty
            pending={share.isPending}
            label="Ownership breakdown unavailable"
          />
        )}
      </section>
      <section className="box">
        <h2>Compare companies</h2>
        <small>
          Sector peers from the dashboard or a ticker of your choice
        </small>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            compare(
              String(new FormData(e.currentTarget).get("peer"))
                .trim()
                .toUpperCase(),
            );
          }}
        >
          <input
            aria-label="Compare ticker"
            name="peer"
            placeholder="Ticker, e.g. MSFT"
            required
          />
          <button className="action">Compare</button>
        </form>
        {other.isError && <small>Comparison unavailable</small>}
        {comparison.map((row) => (
          <button
            key={row.symbol}
            className="between peer"
            onClick={() => choose(row.symbol)}
          >
            <strong>{row.symbol}</strong>
            {cash(row.price, row.currency)}
            <Change value={row.change} />
          </button>
        ))}
      </section>
      <News term={symbol} />
    </>
  );
}
