import { useEffect, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  LineSeries,
  AreaSeries,
  CandlestickSeries,
  HistogramSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  candles,
  points,
  volumes,
  levels,
  ema,
  sma,
  rsi,
  macd,
  type Bar,
} from "@/market";
import { useMarket } from "@/hooks/useMarket";
import { Empty, Tabs } from "./common";
import { num, short } from "./format";
const ranges: Record<string, string> = {
  "1D": "1d",
  "1W": "5d",
  "1M": "1mo",
  "3M": "3mo",
  "1Y": "1y",
  "5Y": "5y",
  ALL: "max",
};
type Row = Bar & { volume: number | null };

export function PriceChart({ symbol }: { symbol: string }) {
  const [range, setRange] = useState("3M"),
    [style, setStyle] = useState("Candles"),
    [overlay, setOverlay] = useState("None");
  const [hover, setHover] = useState<Row>();
  const data = useMarket<Row[]>(
    "bars/" + encodeURIComponent(symbol) + "?period=" + ranges[range],
    true,
    true,
  );
  const ref = useRef<HTMLDivElement>(null);
  const rows = data.data;
  useEffect(() => {
    const host = ref.current;
    if (!host || !rows || rows.length < 2) return;
    const intraday = range === "1D" || range === "1W";
    const chart = createChart(host, {
      height: 325,
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9caabf",
      },
      grid: { vertLines: { visible: false }, horzLines: { color: "#253243" } },
      timeScale: {
        timeVisible: intraday,
        secondsVisible: false,
        borderVisible: false,
      },
      rightPriceScale: { borderVisible: false },
    });
    const timed = <T extends { time: number }>(x: T) => ({
      ...x,
      time: x.time as UTCTimestamp,
    });
    const color = "#4ce0b3";
    if (style === "Candles")
      chart
        .addSeries(CandlestickSeries, {
          upColor: color,
          downColor: "#fa7681",
          wickUpColor: color,
          wickDownColor: "#fa7681",
          borderVisible: false,
        })
        .setData(candles(rows).map(timed));
    else if (style === "Line")
      chart
        .addSeries(LineSeries, { color, lineWidth: 2 })
        .setData(points(rows).map(timed));
    else
      chart
        .addSeries(AreaSeries, {
          lineColor: color,
          topColor: "#32d6ab55",
          bottomColor: "#32d6ab00",
          lineWidth: 2,
        })
        .setData(points(rows).map(timed));
    chart
      .priceScale("right")
      .applyOptions({ scaleMargins: { top: 0.09, bottom: 0.28 } });
    const vol = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      priceLineVisible: false,
      lastValueVisible: false,
    });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    vol.setData(volumes(rows).map(timed));
    const closes = rows.map((b) => b.close);
    const plot = (values: number[], color: string, pane = 0) => {
      chart
        .addSeries(
          LineSeries,
          { color, lineWidth: 2, priceLineVisible: false },
          pane,
        )
        .setData(
          values
            .map((value, i) => timed({ time: rows[i].time, value }))
            .filter((x) => Number.isFinite(x.value)),
        );
    };
    if (overlay === "SMA") plot(sma(closes), "#f5ba56");
    if (overlay === "EMA") plot(ema(closes), "#f5ba56");
    if (overlay === "RSI") plot(rsi(closes), "#beabff", 1);
    if (overlay === "MACD") {
      const m = macd(closes);
      plot(m.line, "#beabff", 1);
      plot(m.signal, "#f5ba56", 1);
    }
    chart.subscribeCrosshairMove((p) =>
      setHover(rows.find((r) => r.time === p.time)),
    );
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [rows, range, style, overlay]);
  const last = rows?.at(-1),
    bar = rows?.find((b) => b.time === hover?.time) ?? last;
  const min =
    overlay === "MACD"
      ? 34
      : overlay === "RSI"
        ? 15
        : overlay === "None"
          ? 0
          : 20;
  return (
    <section className="box">
      <div className="between wrap">
        <Tabs value={range} set={setRange} items={Object.keys(ranges)} />
        <Tabs
          value={style}
          set={setStyle}
          items={["Candles", "Line", "Area"]}
        />
      </div>
      {bar && (
        <small className="readout">
          {new Date(bar.time * 1000)
            .toISOString()
            .slice(0, 16)
            .replace("T", " ")}{" "}
          UTC · O {num(bar.open)} · H {num(bar.high)} · L {num(bar.low)} · C{" "}
          {num(bar.close)} · Vol {short(bar.volume)}
        </small>
      )}
      {(!rows || rows.length < 2) && (
        <Empty
          pending={data.isPending}
          label="Not enough price history for this range"
        />
      )}
      <div ref={ref} className="plot" />
      <Tabs
        value={overlay}
        set={setOverlay}
        items={["None", "SMA", "EMA", "RSI", "MACD"]}
      />
      {min > 0 && (
        <small>
          {(rows?.length ?? 0) < min
            ? "Choose a longer range for this indicator"
            : overlay === "MACD"
              ? "MACD 12/26 · Gold signal 9"
              : overlay + " · " + min + " bars"}
        </small>
      )}
      {rows && rows.length > 1 && (
        <p className="subtle">
          Last {Math.min(rows.length, 20)} bars · Support{" "}
          {num(levels(rows).support)} · Resistance{" "}
          {num(levels(rows).resistance)}
        </p>
      )}
      <a
        className="credit"
        href="https://www.tradingview.com/"
        target="_blank"
        rel="noreferrer"
      >
        Charts by TradingView Lightweight Charts™
      </a>
    </section>
  );
}
