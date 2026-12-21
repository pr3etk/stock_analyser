export const num = (x?: number | null) =>
  x != null && Number.isFinite(x)
    ? x.toLocaleString("en-US", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
      })
    : "—";
export const short = (x?: number | null) =>
  x != null && Number.isFinite(x)
    ? x.toLocaleString("en-US", {
        notation: "compact",
        maximumFractionDigits: 2,
      })
    : "—";
export const cash = (v: number, c: string) =>
  Number.isFinite(v) ? (c === "INR" ? "₹" : "$") + num(v) : "—";
