-- Up Migration
CREATE TABLE bookings (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_id          uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tickets           integer NOT NULL CHECK (tickets >= 1),
  unit_price_paise  integer NOT NULL CHECK (unit_price_paise >= 0),
  total_price_paise integer NOT NULL CHECK (total_price_paise = unit_price_paise * tickets),
  status            text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at         timestamptz NOT NULL,
  cancelled_at      timestamptz NULL,
  CONSTRAINT bookings_cancelled_at_matches_status
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);

CREATE INDEX bookings_user_idx  ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_idx ON bookings (event_id) WHERE status = 'confirmed';

-- Down Migration
DROP TABLE bookings;
