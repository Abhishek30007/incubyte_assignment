-- Up Migration
CREATE TABLE events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            text NOT NULL,
  name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 150),
  venue           text NOT NULL CHECK (char_length(venue) BETWEEN 1 AND 150),
  category        text NOT NULL CHECK (category IN
                    ('concert', 'conference', 'sports', 'theatre', 'comedy', 'festival', 'other')),
  starts_at       timestamptz NOT NULL,
  price_paise     integer NOT NULL CHECK (price_paise >= 0),
  seats_available integer NOT NULL CHECK (seats_available >= 0),
  created_at      timestamptz NOT NULL,
  updated_at      timestamptz NOT NULL,
  CONSTRAINT events_code_key UNIQUE (code),
  CONSTRAINT events_code_upper CHECK (code = upper(code))
);

CREATE INDEX events_starts_at_idx   ON events (starts_at);
CREATE INDEX events_category_idx    ON events (category, starts_at);
CREATE INDEX events_lower_name_idx  ON events (lower(name));
CREATE INDEX events_lower_venue_idx ON events (lower(venue));
CREATE INDEX events_price_idx       ON events (price_paise);

-- Down Migration
DROP TABLE events;
