-- migrate:up

CREATE TABLE events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    venue TEXT NOT NULL,
    category TEXT NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ticket_price INTEGER NOT NULL
        CHECK (ticket_price >= 0),
    available_seats INTEGER NOT NULL
        CHECK (available_seats >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_events_starts_at
    ON events (starts_at)
    WHERE deleted_at IS NULL;

-- migrate:down

DROP TABLE events;
