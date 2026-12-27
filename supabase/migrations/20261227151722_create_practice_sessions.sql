/*
# Practice sessions (pomodoro) table

1. New Tables
- `practice_sessions`
  - `id` (uuid, primary key, auto-generated)
  - `started_at` (timestamp, when the practice session began)
  - `ended_at` (timestamp, when the pomodoro completed)
  - `created_at` (timestamp, row creation time)
2. Security
- Enable RLS on `practice_sessions`.
- Grant SELECT and INSERT to `anon` and `authenticated` (no sign-in in this app, data is intentionally shared).
- Allow anon + authenticated to read and insert rows.
*/

CREATE TABLE IF NOT EXISTS practice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE practice_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON practice_sessions TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read practice sessions" ON practice_sessions;
CREATE POLICY "Anyone can read practice sessions"
ON practice_sessions FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can log practice sessions" ON practice_sessions;
CREATE POLICY "Anyone can log practice sessions"
ON practice_sessions FOR INSERT
TO anon, authenticated
WITH CHECK (true);