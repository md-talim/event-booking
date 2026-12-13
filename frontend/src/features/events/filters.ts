const MAX_PAISE = 2147483647;

export function parsePrice(value: string) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) {
    throw new Error(
      "Enter a non-negative price with up to two decimal places.",
    );
  }
  const [rupees, fraction = ""] = value.split(".");
  const paise = Number(rupees + fraction.padEnd(2, "0"));
  if (paise > MAX_PAISE)
    throw new Error("Prices cannot exceed ₹2,14,74,836.47.");
  return paise;
}

function localBoundary(value: string, end: boolean) {
  const date = new Date(value + "T00:00:00");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith("0000") ||
    isNaN(date.getTime())
  )
    throw new Error("Enter a valid calendar date.");
  if (end) date.setHours(23, 59, 59, 999);
  const iso = date.toISOString();
  if (!/^(?!0000)\d{4}-/.test(iso))
    throw new Error("Date is outside the supported range.");
  // The inclusive PostgreSQL bound also covers sub-millisecond start times.
  return end ? iso.replace(".999Z", ".999999Z") : iso;
}

export function buildEventSearch(data: FormData) {
  const params = new URLSearchParams();
  for (const key of [
    "name",
    "venue",
    "category",
    "startDate",
    "endDate",
    "minPrice",
    "maxPrice",
  ]) {
    const value = String(data.get(key) ?? "").trim();
    if (!value) continue;
    if (key === "minPrice" || key === "maxPrice")
      params.set(key, String(parsePrice(value)));
    else if (key === "startDate" || key === "endDate")
      params.set(key, localBoundary(value, key === "endDate"));
    else params.set(key, value);
  }
  const min = params.get("minPrice");
  const max = params.get("maxPrice");
  if (min && max && Number(min) > Number(max))
    throw new Error("Minimum price cannot exceed maximum price.");
  const start = params.get("startDate");
  const end = params.get("endDate");
  if (start && end && start > end)
    throw new Error("Start date cannot be after end date.");
  return params.toString();
}
