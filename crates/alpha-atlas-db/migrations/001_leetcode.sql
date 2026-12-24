CREATE TABLE IF NOT EXISTS problems (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS problem_search USING fts5(slug UNINDEXED, title);
CREATE TRIGGER IF NOT EXISTS problems_insert AFTER INSERT ON problems BEGIN
    INSERT INTO problem_search (slug, title) VALUES (new.slug, new.title);
END;
CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL REFERENCES problems(slug),
    submitted_at INTEGER NOT NULL,
    verdict TEXT NOT NULL,
    language TEXT,
    runtime TEXT,
    memory TEXT
);
CREATE INDEX IF NOT EXISTS submissions_date ON submissions (submitted_at);
CREATE INDEX IF NOT EXISTS submissions_problem ON submissions (slug, submitted_at);
CREATE TABLE IF NOT EXISTS leetcode_sync (
    username TEXT PRIMARY KEY,
    next_attempt INTEGER NOT NULL DEFAULT 0,
    last_success INTEGER,
    last_error TEXT,
    failures INTEGER NOT NULL DEFAULT 0,
    profile_json TEXT
);
