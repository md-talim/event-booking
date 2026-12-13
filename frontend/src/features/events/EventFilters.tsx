import { useState, type SubmitEvent } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { buildEventSearch } from "./filters";

const fields = [
  ["venue", "Venue", "text"],
  ["category", "Category", "text"],
  ["startDate", "Start date", "date"],
  ["endDate", "End date", "date"],
  ["minPrice", "Minimum price (₹)", "text"],
  ["maxPrice", "Maximum price (₹)", "text"],
];
const inputStyle =
  "block w-full min-w-0 rounded-xl border border-primary/25 bg-surface px-3 py-2.5 text-base font-normal text-ink";

export function EventFilters({
  search,
  onApply,
}: {
  search: string;
  onApply: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const filters = new URLSearchParams(search);
  filters.delete("name");

  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const query = buildEventSearch(new FormData(event.currentTarget));
      setError("");
      onApply(query);
      setExpanded(false);
    } catch (cause) {
      setExpanded(true);
      setError(cause instanceof Error ? cause.message : "Check your filters.");
    }
  }

  return (
    <form
      onSubmit={apply}
      onReset={() => {
        setError("");
        onApply("");
        setExpanded(false);
      }}
      className="my-6 grid grid-cols-2 items-center gap-3 sm:grid-cols-[1fr_auto_auto_auto]"
    >
      <label className="relative col-span-2 min-w-0 sm:col-span-1">
        <span className="sr-only">Event name</span>
        <Search
          aria-hidden
          size={19}
          className="absolute left-4 top-3.5 text-primary"
        />
        <input
          type="search"
          name="name"
          placeholder="Search by event name"
          className={inputStyle + " pl-11"}
        />
      </label>
      <button
        type="button"
        aria-controls="event-filters"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="aria-expanded:max-sm:col-span-full flex cursor-pointer items-center justify-center gap-2 rounded-full border border-primary/30 px-3 py-3 text-sm font-semibold text-primary hover:bg-mint aria-expanded:bg-mint"
      >
        <SlidersHorizontal aria-hidden size={16} /> Filters
        {filters.size > 0 && " (" + filters.size + ")"}
      </button>
      <div
        hidden={!expanded}
        id="event-filters"
        className="col-span-full grid min-w-0 grid-cols-2 gap-3 rounded-2xl bg-mint p-3 sm:order-last sm:grid-cols-3 sm:p-5 lg:grid-cols-6"
      >
        {fields.map(([name, label, type]) => (
          <label
            key={name}
            className="min-w-0 text-sm font-semibold text-primary max-[380px]:col-span-full"
          >
            {label}
            <input
              className={inputStyle + " mt-1.5 max-sm:px-2"}
              name={name}
              type={type}
              inputMode={name.endsWith("Price") ? "decimal" : undefined}
              placeholder={name === "category" ? "Exact category" : undefined}
            />
          </label>
        ))}
      </div>
      <button className="cursor-pointer rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-ink">
        Apply filters
      </button>
      <button
        type="reset"
        className={`cursor-pointer py-1 text-sm font-medium text-primary underline underline-offset-4 sm:col-span-1 sm:px-2 sm:py-3 ${expanded ? "" : "col-span-full"}`}
      >
        Clear filters
      </button>
      {error && (
        <p role="alert" className="order-last col-span-full text-red-800">
          {error}
        </p>
      )}
    </form>
  );
}
