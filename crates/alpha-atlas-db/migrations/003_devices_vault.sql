CREATE TABLE IF NOT EXISTS atlas_devices (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER
);

CREATE TABLE IF NOT EXISTS resume_blobs (
    hash TEXT PRIMARY KEY CHECK(length(hash) = 64),
    bytes BLOB NOT NULL CHECK(length(bytes) <= 26214400),
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS revision_events (
    revision INTEGER PRIMARY KEY,
    card_id TEXT NOT NULL,
    recorded_at INTEGER NOT NULL,
    rating TEXT NOT NULL,
    hints_used INTEGER NOT NULL,
    interval_days INTEGER NOT NULL,
    due_date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS revision_events_card ON revision_events(card_id, revision DESC);
