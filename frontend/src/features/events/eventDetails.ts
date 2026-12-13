import { useEffect, useState } from "react";
const priceFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function formatPrice(paise: number | bigint) {
  const amount = BigInt(paise);
  const fraction = String(amount % 100n).padStart(2, "0");
  return priceFormat.format(amount / 100n).replace(/00$/, fraction);
}
export function formatDate(value: string) {
  const date = new Date(value);
  return dateFormat.format(date) + " · " + timeFormat.format(date);
}
export function useHasStarted(value: string) {
  const startsAt = Date.parse(value);
  const [now, setNow] = useState(Date.now);
  const started = startsAt <= now;
  useEffect(() => {
    if (started) return;
    const delay = Math.min(startsAt - Date.now(), 2147483647);
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [now, startsAt, started]);
  return started;
}
