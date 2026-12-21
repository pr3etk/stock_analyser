import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';

type Position = { shares: number; cost: number };
type TrackerData = { watch: string[]; positions: Record<string, Position> };
type Point = { date: string; price: number };

const examples: Record<string, [string, number]> = {
  AAPL: ['Apple', 192], MSFT: ['Microsoft', 408], NVDA: ['Nvidia', 125],
  'RELIANCE.NS': ['Reliance Industries', 1340], 'TCS.NS': ['Tata Consultancy Services', 3310],
  'INFY.BO': ['Infosys', 1520],
};
const initial: TrackerData = {
  watch: ['AAPL', 'RELIANCE.NS', 'MSFT', 'INFY.BO'],
  positions: { AAPL: { shares: 3, cost: 180 }, 'RELIANCE.NS': { shares: 5, cost: 1400 } },
};
const input = 'rounded-lg px-3 py-2 min-w-0 w-full';
const button = 'rounded-lg bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50';

function sample(symbol: string): Point[] {
  const base = examples[symbol]?.[1];
  if (!base) return [];
  return [0.94, 0.96, 0.95, 0.98, 0.97, 1, 0.99, 1.02, 0.99, 0.98, 1.01, 1]
    .map((factor, i) => ({ date: 'Day ' + (i + 1), price: base * factor }));
}

export default function Tracker({ demo }: { demo: boolean }) {
  const [symbol, select] = useState('AAPL');
  const [term, setTerm] = useState('');
  const [message, setMessage] = useState('');
  const logout = useAuthStore(s => s.logout);
  const client = useQueryClient();
  const key = ['tracker', demo];
  const tracker = useQuery({
    queryKey: key,
    queryFn: async (): Promise<TrackerData> => demo ? initial : (await apiClient.get('/tracker')).data,
    staleTime: Infinity,
  });
  const save = useMutation({
    mutationFn: async (next: TrackerData) => {
      if (!demo) await apiClient.put('/tracker', next);
      return next;
    },
    onSuccess: next => client.setQueryData(key, next),
  });
  const prices = useQuery({
    queryKey: ['prices', symbol],
    queryFn: async () => (await apiClient.get<Point[]>('/prices/' + encodeURIComponent(symbol), { timeout: 10000 })).data,
  });
  const points = prices.data ?? (demo ? sample(symbol) : []);
  const last = points.at(-1);
  const indian = symbol.endsWith('.NS') || symbol.endsWith('.BO');
  const money = (value: number) => value.toLocaleString(indian ? 'en-IN' : 'en-US',
    { style: 'currency', currency: indian ? 'INR' : 'USD' });
  const position = tracker.data?.positions[symbol];
  const gain = position && last ? (last.price - position.cost) * position.shares : undefined;
  const watch = tracker.data?.watch ?? [];
  const watched = watch.includes(symbol);
  const matches = Object.entries(examples).filter(([ticker, [name]]) =>
    (ticker + ' ' + name).toUpperCase().includes(term.trim().toUpperCase()));
  function choose(ticker: string) {
    select(ticker);
    setTerm('');
    setMessage('');
  }

  return <main className="mx-auto max-w-6xl px-5 pb-12">
    <header className="flex items-center justify-between border-b border-white/10 py-6">
      <h1 className="font-display text-2xl font-bold">Stock<span className="text-indigo-400">IQ</span></h1>
      <button onClick={() => { client.clear(); logout(); }}>Sign out</button>
    </header>
    {demo && <p className="mt-5 text-indigo-200">Demo · Changes reset on reload or sign out.</p>}
    <form className="mt-6 flex gap-2" onSubmit={e => {
      e.preventDefault();
      const ticker = term.trim().toUpperCase();
      if (/^[A-Z][A-Z0-9&-]{0,19}(\.(NS|BO))?$/.test(ticker)) choose(ticker);
      else if (matches.length === 1) choose(matches[0][0]);
      else setMessage('Enter a ticker such as AAPL, TCS.NS or INFY.BO.');
    }}>
      <input className={input} aria-label="Ticker" required placeholder="Search a US ticker or use .NS for NSE and .BO for BSE"
        value={term} onChange={e => setTerm(e.target.value)} />
      <button className={button}>Search</button>
    </form>
    {message && <p role="alert">{message}</p>}
    <div className="flex flex-wrap gap-3 py-4 text-xs text-indigo-200">
      {matches.map(([ticker, [name]]) => <button key={ticker} title={name} onClick={() => choose(ticker)}>{ticker}</button>)}
    </div>
    <div className="grid gap-5 md:grid-cols-[1fr_16rem]">
      <section className="card min-w-0 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{symbol} <span className="text-sm text-slate-400">{examples[symbol]?.[0]}</span></h2>
          {tracker.data && <button className="text-indigo-300" disabled={save.isPending}
            onClick={() => save.mutate({ positions: tracker.data!.positions,
              watch: watched ? watch.filter(t => t !== symbol) : [...watch, symbol] })}>
            {watched ? 'Remove from watchlist' : '+ Watch'}</button>}
        </div>
        {last ? <>
          <p className="mt-5 text-3xl font-bold">{money(last.price)}</p>
          <p className="mb-4 text-sm text-slate-300">{prices.data ? (points.length === 1 ? 'One price available · ' : '1 month · Daily prices through ') + last.date :
            'Illustrative sample prices · ' + (prices.isFetching ? 'Checking market data…' : 'Market data unavailable')}</p>
          {points.length > 1 && <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={points}>
              <XAxis dataKey="date" minTickGap={28} tick={{fontSize: 11}} />
              <YAxis hide domain={['dataMin', 'dataMax']} />
              <Tooltip formatter={value => money(Number(value))} contentStyle={{background: '#13131f'}} />
              <Area dataKey="price" stroke="#818cf8" strokeWidth={3} fill="#6366f1" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>}
        </> : <p className="py-12">{prices.isPending ? 'Loading prices…' : 'No prices available. Check the ticker or try again later.'}</p>}
        {tracker.data && <form key={symbol + String(!!position)} className="mt-5 space-y-3 border-t border-white/10 pt-5" onSubmit={e => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const entry = { shares: Number(form.get('shares')), cost: Number(form.get('cost')) };
          save.mutate({ watch, positions: { ...tracker.data!.positions, [symbol]: entry } });
        }}>
          <h3 className="font-semibold">Your holding</h3>
          <div className="grid grid-cols-2 gap-3">
            <label>Shares<input className={input} required name="shares" type="number" min="1" max="10000000" defaultValue={position?.shares} /></label>
            <label>Average cost ({indian ? '₹' : '$'})<input className={input} required name="cost" type="number" step="0.01" min="0.01" max="100000000" defaultValue={position?.cost} /></label>
          </div>
          <button className={button} disabled={save.isPending}>Save holding</button>
          {position && <button className="pl-4" type="button" disabled={save.isPending} onClick={() => {
            const positions = { ...tracker.data!.positions };
            delete positions[symbol];
            save.mutate({ watch, positions });
          }}>Remove</button>}
          {gain !== undefined && <p className={gain >= 0 ? 'text-emerald-400' : 'text-red-400'}>
            {prices.data ? 'Unrealized' : 'Sample'} gain/loss {money(gain)}</p>}
        </form>}
        {save.isError && <p role="alert">Could not save changes. Check your entries and try again.</p>}
      </section>
      <aside className="card space-y-6 self-start p-5">
        {tracker.isError && <p>Unable to load saved data. Please reload.</p>}
        {tracker.data && [watch, Object.keys(tracker.data.positions)].map((list, i) =>
          <section key={i}>
            <h2 className="mb-2 font-semibold">{i ? 'Portfolio' : 'Watchlist'}</h2>
            {!list.length && <p className="text-slate-400">{i ? 'Save a holding to start.' : 'Select a stock and tap + Watch.'}</p>}
            {list.map(t => <button key={t} onClick={() => choose(t)}
              className={'block w-full border-t border-white/10 py-3 text-left ' + (t === symbol ? 'text-indigo-300' : '')}>
              {t} {i === 1 && <span className="float-right text-slate-400">× {tracker.data.positions[t].shares}</span>}
            </button>)}
          </section>)}
      </aside>
    </div>
  </main>;
}
