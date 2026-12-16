/*
  # The person's chosen theme

  The app gains a light theme, Shoreline, beside the default Tidepool. Which
  one a person has picked in Settings is stored here.

  Comfort mode is deliberately not a value of this column. It is a state with
  its own columns (comfort_mode, comfort_until) and wins over this choice
  whenever it is on; see resolveThemeName() in src/theme/theme.ts.

  Unconstrained text, like `accent`, so an older build meeting a newer value
  falls back to the default in toBaseThemeName() rather than erroring.

  `accent` is left in place. The four accents are being retired with the move
  to Tidepool, but shipped builds still read and write that column.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT 'tidepool';

COMMENT ON COLUMN profiles.theme IS
  'Which theme the app wears when comfort mode is off: tidepool (default) or shoreline. Presentational only; nothing server-side reads it. The app never follows the phone''s light/dark setting. See src/theme/theme.ts in the native app.';
