// Direct port of the web app's src/lib/timeFormat.ts. The user's choice lives
// on profiles.time_format; every clock time shown to them goes through here so
// a 24-hour preference is honoured consistently rather than per-screen.

export type TimeFormat = '12hr' | '24hr';

/**
 * The house clock: "8:16 pm" (lowercase, with a space, as in the design
 * system's voice samples) or "20:16". Built by hand rather than with
 * toLocaleTimeString, which wrote "8:16 PM", "8:16 p.m." or "20:16" depending
 * on the phone's locale and JS engine, so one screen could disagree with the
 * next.
 */
function clock(h: number, m: string, format: TimeFormat): string {
  if (format === '24hr') return `${String(h).padStart(2, '0')}:${m}`;
  const period = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function formatTime(dateString: string, format: TimeFormat): string {
  const date = new Date(dateString);
  return clock(date.getHours(), String(date.getMinutes()).padStart(2, '0'), format);
}

/**
 * A stored 'HH:MM' or 'HH:MM:SS' window time, as a person reads a clock.
 *
 * Lives here rather than in settings-sheets.tsx, where it started: the Today
 * body card needs it too, and a card on Today should not be importing the
 * Settings sheets (and the date picker behind them) to print a time. Note the
 * seconds: Postgres hands back `time` columns as '16:00:00', and rendering that
 * raw is where "Opens at 16:00:00" came from.
 */
export function formatWindowTime(time: string, fmt: TimeFormat): string {
  const [hStr, mStr] = time.split(':');
  const h = parseInt(hStr, 10);
  return clock(h, mStr ?? '00', fmt);
}
