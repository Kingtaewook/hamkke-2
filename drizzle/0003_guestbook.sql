CREATE TABLE guestbook_meetings (
  meeting TEXT PRIMARY KEY NOT NULL,
  generation TEXT NOT NULL,
  closed INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE guestbook_posts (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting TEXT NOT NULL,
  generation TEXT NOT NULL,
  post_id TEXT NOT NULL,
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL,
  posted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(meeting, generation, post_id)
);
--> statement-breakpoint
CREATE INDEX guestbook_listing ON guestbook_posts(meeting, generation, sequence);
