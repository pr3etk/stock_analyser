import { useEffect, useState } from "react";
import { useMarket } from "@/hooks/useMarket";
import {
  active,
  extremes,
  heat,
  isOpen,
  movers,
  screen,
  sectors,
  trending,
  type Quote,
} from "@/market";
import {
  Change,
  Empty,
  News,
  Spark,
  StockRows,
  Tabs,
  type PickStock,
} from "./common";
import { num } from "./format";

function Indices({ global = false }: { global?: boolean }) {
  const data = useMarket<Quote[]>(global ? "global" : "indices", true, true);
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="indices">
      {data.data?.length ? (
        data.data.map((q) => (
          <div
            key={q.symbol}
            className="index"
            title={new Date(q.at * 1000).toLocaleString()}
          >
            <div className="between">
              <strong>{q.name}</strong>
              <small className={isOpen(q, now) ? "rise" : ""}>
                {isOpen(q, now) ? "● Open" : "Closed"}
              </small>
            </div>
            <b>{num(q.price)}</b>
            <div className="between">
              <Change value={q.change} />
              <Spark row={q} />
            </div>
          </div>
        ))
      ) : (
        <Empty pending={data.isPending} label="Index feed unavailable" />
      )}
    </div>
  );
}

function Calendar({ region, choose }: { region: string; choose: PickStock }) {
  const events = useMarket<{ symbol: string; date: string; purpose: string }[]>(
    "events/" + region,
  );
  return (
    <section className="box">
      <h2>Upcoming events</h2>
      <small>
        {region === "IN" ? "NSE board meetings" : "Nasdaq · Next earnings date"}
      </small>
      <div className="events">
        {events.data?.length ? (
          events.data.map((e, i) => (
            <button key={i} className="event" onClick={() => choose(e.symbol)}>
              <time>
                {new Date(e.date + "T12:00:00").toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })}
              </time>
              <span>
                {e.symbol}
                <small>{e.purpose}</small>
              </span>
            </button>
          ))
        ) : (
          <Empty
            pending={events.isPending}
            label="No calendar entries available"
          />
        )}
      </div>
    </section>
  );
}

export function Overview({
  region,
  choose,
  screener,
}: {
  region: string;
  choose: PickStock;
  screener: boolean;
}) {
  const stocks = useMarket<Quote[]>("stocks/" + region, true, true);
  const rows = stocks.data ?? [];
  const [tab, set] = useState("Gainers");
  const [filter, update] = useState(["", "", "", "", ""]);
  const groups = sectors(rows);
  const lists: Record<string, Quote[]> = {
    Gainers: movers(rows, true),
    Losers: movers(rows, false),
    Active: active(rows),
    Trending: trending(rows),
    "52W high": extremes(rows, "high"),
    "52W low": extremes(rows, "low"),
  };
  const visible = screener
    ? screen(rows, filter[0], filter[1], filter[2], filter[3], filter[4])
    : lists[tab];
  return (
    <>
      {!screener && <Indices />}
      <div className={screener ? "" : "split"}>
        <section className="box">
          <div className="between">
            <h2>{screener ? "Stock screener" : "Market movers"}</h2>
            <small>
              {rows.length} / 12 selected {region === "IN" ? "NSE" : "US"}{" "}
              stocks
            </small>
          </div>
          {screener ? (
            <div className="filters">
              <label>
                Sector
                <select
                  value={filter[0]}
                  onChange={(e) => update([e.target.value, ...filter.slice(1)])}
                >
                  <option value="">All sectors</option>
                  {groups.map((g) => (
                    <option key={g.name}>{g.name}</option>
                  ))}
                </select>
              </label>
              {["Min price", "Max price", "Min change %", "Min volume"].map(
                (name, i) => (
                  <label key={name}>
                    {name}
                    <input
                      type="number"
                      value={filter[i + 1]}
                      onChange={(e) =>
                        update(
                          filter.map((v, n) =>
                            n === i + 1 ? e.target.value : v,
                          ),
                        )
                      }
                    />
                  </label>
                ),
              )}
              <button
                className="link"
                onClick={() => update(["", "", "", "", ""])}
              >
                Reset
              </button>
            </div>
          ) : (
            <>
              <Tabs items={Object.keys(lists)} value={tab} set={set} />
              <small>
                {tab === "Trending"
                  ? "Ranked by absolute daily move"
                  : tab.startsWith("52")
                    ? "Closest to the annual " + tab.slice(4)
                    : tab === "Active"
                      ? "Ranked by shares traded"
                      : "Ranked by daily percentage change"}
              </small>
            </>
          )}
          {visible.length ? (
            <StockRows
              rows={visible}
              choose={choose}
              stat={
                screener
                  ? "volume"
                  : tab === "52W high"
                    ? "high"
                    : tab === "52W low"
                      ? "low"
                      : "volume"
              }
            />
          ) : (
            <Empty
              pending={stocks.isPending}
              label={
                rows.length ? "No matching stocks" : "Stock feed unavailable"
              }
            />
          )}
        </section>
        {!screener && (
          <section className="box">
            <h2>Sector performance</h2>
            <small>Equal-weight daily change</small>
            {groups.map((g) => (
              <div className="group" key={g.name}>
                <div className="between">
                  {g.name}
                  <Change value={g.change} />
                </div>
                <div className="track">
                  <i
                    style={{
                      width: Math.min(100, Math.abs(g.change) * 30) + "%",
                      background: g.change >= 0 ? "var(--up)" : "var(--down)",
                    }}
                  />
                </div>
              </div>
            ))}
            <h3>Market heatmap</h3>
            <div className="tiles">
              {rows.map((q) => (
                <button
                  key={q.symbol}
                  onClick={() => choose(q.symbol)}
                  style={{ background: heat(q.change) }}
                >
                  {q.symbol.split(".")[0]}
                  <small>{num(q.change)}%</small>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      {!screener && (
        <>
          <h2>Global markets</h2>
          <Indices global />
          <div className="split">
            <News />
            <Calendar region={region} choose={choose} />
          </div>
        </>
      )}
    </>
  );
}
