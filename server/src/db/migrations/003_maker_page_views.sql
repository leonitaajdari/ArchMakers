-- ArchMakers — migration 003: page views of company pages
-- Based on docs/flow-3.md, step 2 (Pro stats: "230 page views").
-- Adds one table; changes and deletes nothing. No data is inserted.
--
-- One row per listing and day. Only the number is stored: nothing about the
-- visitor (no IP address, no cookie, no user id).
CREATE TABLE maker_page_views (
  maker_id INTEGER NOT NULL REFERENCES makers (id) ON DELETE CASCADE,
  day      TEXT    NOT NULL,                    -- 'YYYY-MM-DD' in UTC
  views    INTEGER NOT NULL CHECK (views > 0),
  PRIMARY KEY (maker_id, day)
) STRICT;
