DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE discoveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body_id TEXT NOT NULL UNIQUE,
  method TEXT NOT NULL,
  discovered_at INTEGER NOT NULL
);
