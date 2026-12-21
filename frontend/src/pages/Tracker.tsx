import { lazy, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChartNoAxesCombined,
  Search,
  LogOut,
  ChartCandlestick,
  WalletCards,
  ListFilter,
  LayoutDashboard,
  Bookmark,
} from "lucide-react";
import { apiClient } from "@/api/client";
import { useAuthStore } from "@/store/authStore";
import { useMarket } from "@/hooks/useMarket";
import { wallet, visit, currency } from "@/market";
import { Overview } from "@/exchange/Overview";
import { Wallet } from "@/exchange/Paper";
import type { TrackerData } from "@/exchange/Stock";
import { Logo, Tabs, Empty, type Company } from "@/exchange/common";
import "../exchange/style.css";

const Stock = lazy(() => import("@/exchange/Stock"));
const initial: TrackerData = {
  revision: 0,
  watch: ["AAPL", "RELIANCE.NS", "MSFT", "INFY.BO"],
  positions: {
    AAPL: { shares: 3, cost: 180 },
    "RELIANCE.NS": { shares: 5, cost: 1400 },
  },
  paper: null,
};
const menu = [
  ["Markets", LayoutDashboard],
  ["Stock", ChartCandlestick],
  ["Screener", ListFilter],
  ["Watchlist", Bookmark],
  ["Portfolio", WalletCards],
] as const;
export default function Tracker({ demo }: { demo: boolean }) {
  const [page, show] = useState("Markets"),
    [symbol, select] = useState("AAPL"),
    [region, setRegion] = useState("India");
  const [query, search] = useState(""),
    [term, set] = useState(""),
    [recent, remember] = useState<string[]>([]);
  const logout = useAuthStore((s) => s.logout);
  const client = useQueryClient();
  const key = ["tracker", demo];
  const tracker = useQuery({
    queryKey: key,
    queryFn: async (): Promise<TrackerData> =>
      demo ? initial : (await apiClient.get("/tracker")).data,
    staleTime: Infinity,
  });
  const mutation = useMutation({
    mutationFn: async (change: Partial<TrackerData>) => {
      const next = { ...tracker.data!, ...change };
      return demo
        ? next
        : (await apiClient.put<TrackerData>("/tracker", next)).data;
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
    },
  });
  const save = async (change: Partial<TrackerData>) => {
    await mutation.mutateAsync(change);
  };
  useEffect(() => {
    const timer = setTimeout(() => set(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const result = useMarket<Company[]>(
    "search?term=" + encodeURIComponent(term),
    !!term,
  );
  function choose(s: string) {
    if (!s) return;
    remember((prev) => visit(prev, s));
    select(s);
    show("Stock");
    search("");
    set("");
    window.scrollTo(0, 0);
  }
  const data = tracker.data,
    account = data?.paper ?? wallet();
  const rows = (list: string[]) => (
    <div className="choices">
      {list.map((t) => (
        <button key={t} className="stock" onClick={() => choose(t)}>
          <Logo symbol={t} />
          {t}
        </button>
      ))}
    </div>
  );
  return (
    <div className="iq">
      <header>
        <div className="shell between">
          <button className="brand" onClick={() => show("Markets")}>
            <ChartNoAxesCombined size={26} />
            StockIQ
          </button>
          <form
            className="finder"
            onSubmit={async (e) => {
              e.preventDefault();
              const value = query.trim().toUpperCase();
              if (!value) return;
              const matches =
                (term === query.trim() && result.data) ||
                (await client
                  .fetchQuery({
                    queryKey: [
                      "market",
                      "search?term=" + encodeURIComponent(query.trim()),
                    ],
                    queryFn: async () =>
                      (
                        await apiClient.get<Company[]>("/market/search", {
                          params: { term: query.trim() },
                        })
                      ).data,
                  })
                  .catch(() => []));
              const exact = matches?.find((x) => x.symbol === value);
              if (exact || matches?.length)
                choose(exact?.symbol ?? matches![0].symbol);
              else if (/^[A-Z][A-Z0-9&-]{0,19}(\.(NS|BO))?$/.test(value))
                choose(value);
            }}
          >
            <Search size={17} />
            <input
              aria-label="Find stocks"
              placeholder="Search companies or tickers"
              value={query}
              maxLength={60}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") search("");
              }}
            />
            {query.trim() && (
              <div className="matches box">
                {term !== query.trim() || result.isFetching ? (
                  <small>Searching…</small>
                ) : result.data?.length ? (
                  result.data.map((r) => (
                    <button
                      type="button"
                      key={r.symbol}
                      className="stock"
                      onClick={() => choose(r.symbol)}
                    >
                      <Logo symbol={r.symbol} />
                      <span>
                        {r.name}
                        <small>
                          {r.exchange} · {r.symbol}
                        </small>
                      </span>
                    </button>
                  ))
                ) : (
                  <small>
                    No matching companies. Press Enter to try an exact ticker.
                  </small>
                )}
                <button
                  type="button"
                  className="link"
                  onClick={() => search("")}
                >
                  Close
                </button>
              </div>
            )}
          </form>
          <button
            aria-label="Sign out"
            className="sign"
            onClick={() => {
              client.clear();
              logout();
            }}
          >
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </header>
      <main className="shell stack">
        <nav>
          {menu.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={page === name ? "page" : undefined}
              onClick={() => {
                if (name === "Stock") choose(symbol);
                else show(name);
                search("");
              }}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </nav>
        <div className="between wrap">
          <div>
            <h1>
              {page === "Stock"
                ? symbol
                : page === "Portfolio"
                  ? "Paper portfolio"
                  : page}
            </h1>
            <small>
              {demo
                ? "Demo · Edits reset on reload or sign out"
                : "Paper trading · Virtual funds only"}{" "}
              · Delayed market data
            </small>
          </div>
          {["Markets", "Screener"].includes(page) && (
            <Tabs items={["India", "US"]} value={region} set={setRegion} />
          )}
          {page !== "Portfolio" && (
            <button className="balances" onClick={() => show("Portfolio")}>
              ₹{(account.cash.INR / 100).toLocaleString("en-IN")} $
              {(account.cash.USD / 100).toLocaleString("en-US")} <b>+ Funds</b>
            </button>
          )}
        </div>
        {mutation.isError && (
          <p role="alert" className="fall">
            Save failed. Reload to check for changes from another tab.
          </p>
        )}
        {recent.length > 0 && (
          <div className="recent">
            <small>Recently viewed</small>
            {recent.map((s) => (
              <button key={s} onClick={() => choose(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {["Markets", "Screener"].includes(page) && (
          <Overview
            key={page + region}
            region={region === "India" ? "IN" : "US"}
            choose={choose}
            screener={page === "Screener"}
          />
        )}
        {!data ? (
          <Empty
            pending={tracker.isPending}
            label="Unable to load your account. Reload to retry."
          />
        ) : (
          <>
            {page === "Stock" && (
              <Stock
                key={symbol}
                {...{ symbol, account, choose, save, demo }}
                tracker={data}
                busy={mutation.isPending}
              />
            )}
            {page === "Watchlist" && (
              <section className="box">
                <h2>Saved stocks</h2>
                {data.watch.length ? (
                  rows(data.watch)
                ) : (
                  <p>Choose a stock and select + Watch.</p>
                )}
              </section>
            )}
            {page === "Portfolio" && (
              <>
                <Wallet
                  choose={choose}
                  account={account}
                  busy={mutation.isPending}
                  save={(paper) => save({ paper })}
                />
                <section className="box">
                  <h2>Manual holdings</h2>
                  <small>
                    Tracked separately. Open a stock to edit its holding.
                  </small>
                  {Object.entries(data.positions).map(([s, p]) => (
                    <button
                      className="between peer"
                      key={s}
                      onClick={() => choose(s)}
                    >
                      <b>{s}</b>
                      {p.shares} shares · {currency(s)} {p.cost}
                    </button>
                  ))}
                </section>
              </>
            )}
          </>
        )}
        {page === "Markets" && data && (
          <section className="box">
            <h2>Watchlist</h2>
            {rows(data.watch)}
          </section>
        )}
        <footer>
          StockIQ / Yahoo Finance prices may be delayed. All trading and order
          depth are simulated.
        </footer>
      </main>
    </div>
  );
}
