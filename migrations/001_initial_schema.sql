-- ============================================================
-- APA Foster Tracker — Initial Schema
-- Run this in your Supabase project: SQL Editor → New Query
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── fosters ──────────────────────────────────────────────────
-- One row per foster animal (pregnant cat or bottle-baby litter).
CREATE TABLE fosters (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  type          TEXT        NOT NULL
                            CHECK (type IN ('pregnant_cat', 'bottle_baby', 'dog', 'cat')),
  name          TEXT        NOT NULL,
  breed         TEXT,
  apa_number    TEXT,                        -- APA internal ID
  age_estimate  TEXT,                        -- Freeform, e.g. "~1 year"
  gender        TEXT        CHECK (gender IN ('female', 'male')),
  intake_date   DATE        NOT NULL,
  birth_date    DATE,                        -- NULL if not yet born / pre-birth intake
  litter_letter TEXT,                        -- e.g. "B" — assigned by mentor after birth
  litter_number TEXT,                        -- e.g. "B-24"
  status        TEXT        NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'archived')),
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── kittens ──────────────────────────────────────────────────
-- One row per kitten in a litter.
CREATE TABLE kittens (
  id               UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  foster_id        UUID        NOT NULL REFERENCES fosters(id) ON DELETE CASCADE,
  placeholder_name TEXT,                    -- "Kitten 1", "Kitten 2" until litter letter
  name             TEXT,                    -- Final name (must start with litter letter)
  apa_number       TEXT,
  gender           TEXT        CHECK (gender IN ('female', 'male', 'unknown')),
  color_markings   TEXT,
  birth_date       DATE,
  status           TEXT        NOT NULL DEFAULT 'active'
                               CHECK (status IN ('active', 'adopted', 'deceased')),
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── weight_feeding_logs ──────────────────────────────────────
-- Weigh-feed-weigh entries per kitten. Every entry has a timestamp.
-- Post-weight is optional (can log pre-weight only).
CREATE TABLE weight_feeding_logs (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  kitten_id     UUID        NOT NULL REFERENCES kittens(id) ON DELETE CASCADE,
  logged_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pre_weight_g  INTEGER     NOT NULL CHECK (pre_weight_g > 0),
  post_weight_g INTEGER              CHECK (post_weight_g > 0),
  feeding_type  TEXT        NOT NULL
                            CHECK (feeding_type IN ('nursing', 'bottle', 'gruel', 'syringe', 'weight_only')),
  notes         TEXT
);

-- ── medical_events ───────────────────────────────────────────
-- Tracks milestones for both kittens and mom (polymorphic via animal_type).
-- Rows are auto-calculated from birth date when a litter is logged.
CREATE TABLE medical_events (
  id             UUID  PRIMARY KEY DEFAULT uuid_generate_v4(),
  animal_id      UUID  NOT NULL,             -- FK to kittens.id OR fosters.id
  animal_type    TEXT  NOT NULL CHECK (animal_type IN ('kitten', 'foster')),
  event_type     TEXT  NOT NULL
                       CHECK (event_type IN (
                         'fvrcp', 'dewormer', 'felv_test', 'flea_prevention',
                         'microchip', 'wellness_exam', 'rabies', 'spay_neuter', 'other'
                       )),
  due_date       DATE,                       -- Auto-calculated; shown as range for FVRCP
  completed_date DATE,                       -- NULL until foster marks done
  notes          TEXT
);

-- ── email_logs ───────────────────────────────────────────────
-- Snapshot of every email sent through the app. Never auto-sends.
CREATE TABLE email_logs (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  foster_id  UUID        NOT NULL REFERENCES fosters(id) ON DELETE CASCADE,
  type       TEXT        NOT NULL
             CHECK (type IN ('birth_alert', 'kitten_summary', 'weekly_weight', 'mentor_note')),
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subject    TEXT        NOT NULL,
  body       TEXT        NOT NULL            -- Snapshot of what was sent
);

-- ── Indexes ──────────────────────────────────────────────────
CREATE INDEX idx_kittens_foster_id              ON kittens(foster_id);
CREATE INDEX idx_weight_feeding_logs_kitten_id  ON weight_feeding_logs(kitten_id);
CREATE INDEX idx_weight_feeding_logs_logged_at  ON weight_feeding_logs(logged_at DESC);
CREATE INDEX idx_medical_events_animal_id       ON medical_events(animal_id);
CREATE INDEX idx_fosters_status                 ON fosters(status);

-- ── Row Level Security ────────────────────────────────────────
-- RLS enabled now, permissive policies for MVP (single user, no auth).
-- Tighten in v2 when multi-user / mentor login is added.
ALTER TABLE fosters             ENABLE ROW LEVEL SECURITY;
ALTER TABLE kittens             ENABLE ROW LEVEL SECURITY;
ALTER TABLE weight_feeding_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_events      ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_logs          ENABLE ROW LEVEL SECURITY;

CREATE POLICY "mvp_allow_all_fosters"             ON fosters             FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "mvp_allow_all_kittens"             ON kittens             FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "mvp_allow_all_weight_feeding_logs" ON weight_feeding_logs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "mvp_allow_all_medical_events"      ON medical_events      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "mvp_allow_all_email_logs"          ON email_logs          FOR ALL USING (true) WITH CHECK (true);
