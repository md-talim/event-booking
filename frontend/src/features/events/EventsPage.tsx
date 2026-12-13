export function EventsPage() {
  return (
    <>
      <h1>Discover events</h1>
      <svg
        aria-hidden="true"
        viewBox="0 0 1080 240"
        preserveAspectRatio="xMidYMid slice"
        className="mt-8 h-40 w-full rounded-2xl bg-mint text-primary sm:mt-12 sm:h-auto"
      >
        {/* Arched stage and crossed spotlights */}
        <path fill="currentColor" d="M300 240a240 240 0 0 1 480 0Z" />
        <path className="fill-accent" d="M390 0h38l240 240H510z" />
        <path className="fill-mint" d="M652 0h38L570 240H412z" />
        <circle cx="540" cy="174" r="48" fill="currentColor" />
        <path
          className="fill-accent"
          d="M540 138Q543 171 576 174Q543 177 540 210Q537 177 504 174Q537 171 540 138"
        />
        {/* Stepped seating */}
        {[0, 1].map((side) => (
          <g
            key={side}
            transform={side ? "translate(1080 0) scale(-1 1)" : undefined}
          >
            <circle cx="92" cy="64" r="92" className="fill-accent" />
            <path fill="currentColor" d="M0 54h84v46h84v46h84v46h84v48H0Z" />
            {[0, 1, 2, 3].map((i) => (
              <path
                key={i}
                d={`M0 ${76 + i * 46}h${84 * (i + 1)}`}
                className="stroke-mint"
                strokeWidth="2"
              />
            ))}
          </g>
        ))}
      </svg>
    </>
  );
}
