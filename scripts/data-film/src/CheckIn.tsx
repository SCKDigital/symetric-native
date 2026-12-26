// A check-in, start to finish, as it really runs: a due check-in on Today,
// Log now, three sliders moved, Done, and Today again.
//
// The screen is a recording of the app (record-checkin.mjs), played back at
// the speed it happened. This file adds the phone around it, the dot where
// the finger was, and three captions. It draws no app UI of its own.

import { Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import rec from './checkin.generated.json';
import { BG, Foot, INK, MARGIN, MUTED, Stage, W, display, ramp, rise, RAISED, LINE } from './kit';

const LEAD = 26; // frames before the recording starts playing
const TAIL = 40; // frames the last screen holds
export const CHECK_IN_FRAMES = LEAD + Math.ceil((rec.length / 1000) * 30) + TAIL;

// The phone: the recording is 390 x 844 points, drawn at this scale.
const SCALE = 1.31;
const SCREEN_W = rec.width * SCALE;
const SCREEN_H = rec.height * SCALE;
const BEZEL = 13;
const PHONE_TOP = 452;
const SCREEN_LEFT = (W - SCREEN_W) / 2;

type Touch = { t: number; x: number; y: number; down: boolean };
type Stroke = { from: number; to: number; points: Touch[] };

// One stroke per touch: a tap is a short one, a drag a long one.
const strokes: Stroke[] = [];
for (const p of rec.touches as Touch[]) {
  const open = strokes[strokes.length - 1];
  if (open && open.to === -1) {
    if (p.down) open.points.push(p);
    else open.to = p.t;
  } else if (p.down) strokes.push({ from: p.t, to: -1, points: [p] });
}

const FINGER_IN = 110; // ms the dot takes to arrive before a touch
const FINGER_OUT = 240; // ms it lingers after the finger lifts

/** Where the finger was at `ms` of the recording. Shared with HeroLoop. */
export const Finger = ({ ms, scale = SCALE }: { ms: number; scale?: number }) => {
  const s = strokes.find((k) => ms >= k.from - FINGER_IN && ms <= k.to + FINGER_OUT);
  if (!s) return null;
  const at = [...s.points].reverse().find((p) => p.t <= ms) ?? s.points[0];
  const arriving = Math.min(1, (ms - (s.from - FINGER_IN)) / FINGER_IN);
  const leaving = ms > s.to ? 1 - (ms - s.to) / FINGER_OUT : 1;
  const pressed = ms >= s.from && ms <= s.to + 60;
  const size = 46 * scale * (pressed ? 0.86 : 1);
  return (
    <div
      style={{
        position: 'absolute',
        left: at.x * scale - size / 2,
        top: at.y * scale - size / 2,
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: 'rgba(226, 232, 240, 0.30)',
        border: '2px solid rgba(226, 232, 240, 0.55)',
        opacity: Math.max(0, arriving * leaving),
      }}
    />
  );
};

// A grey set-up line and a white payoff, swapped as the check-in moves on.
const CAPTIONS = [
  { from: 0, a: 'A few times a day,', b: 'a check-in arrives.' },
  { from: rec.marks.form, a: 'Sliders rest at your usual.', b: 'Move what’s different.' },
  { from: rec.marks.logged, a: 'That’s it.', b: 'Back to your day.' },
];

const Caption = ({ frame, fps }: { frame: number; fps: number }) => (
  <>
    {CAPTIONS.map((c, i) => {
      const start = i === 0 ? 0 : LEAD + Math.round((c.from / 1000) * fps);
      const next = CAPTIONS[i + 1];
      const end = next ? LEAD + Math.round((next.from / 1000) * fps) : Infinity;
      if (frame < start || frame >= end) return null;
      const leaving = next ? 1 - ramp(frame, end - 7, 7) : 1;
      return (
        <div key={c.a} style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 252, opacity: leaving, fontFamily: display, fontWeight: 800, fontSize: 68, lineHeight: 1.08, letterSpacing: '-0.035em', whiteSpace: 'nowrap' }}>
          <div style={{ color: MUTED, ...rise(ramp(frame, start + 2, 12)) }}>{c.a}</div>
          <div style={{ color: INK, ...rise(ramp(frame, start + 9, 14)) }}>{c.b}</div>
        </div>
      );
    })}
  </>
);

export const CheckIn = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (rec.frames.length === 0) throw new Error('No recording: run `npm run record:checkin` first');

  // Recording time, held at its first frame through the lead and at its last
  // through the tail.
  const ms = Math.min(rec.length, Math.max(0, ((frame - LEAD) / fps) * 1000));
  const shot = [...rec.frames].reverse().find((f) => f.t <= ms) ?? rec.frames[0];
  const arrive = ramp(frame, 4, 20);

  return (
    <Stage>
      <Caption frame={frame} fps={fps} />
      <div
        style={{
          position: 'absolute',
          left: SCREEN_LEFT - BEZEL,
          top: PHONE_TOP - BEZEL,
          width: SCREEN_W + BEZEL * 2,
          height: SCREEN_H + BEZEL * 2,
          borderRadius: 74,
          backgroundColor: RAISED,
          boxShadow: `inset 0 0 0 1px ${LINE}, 0 40px 100px rgba(0, 0, 0, 0.5)`,
          ...rise(arrive, 44),
        }}>
        <div style={{ position: 'absolute', left: BEZEL, top: BEZEL, width: SCREEN_W, height: SCREEN_H, borderRadius: 61, overflow: 'hidden', backgroundColor: BG }}>
          <Img src={staticFile(`checkin/${shot.file}`)} style={{ width: SCREEN_W, height: SCREEN_H, display: 'block' }} />
          <Finger ms={frame < LEAD ? -1e6 : ms} />
        </div>
      </div>
      <Foot frame={frame} at={10} note="Sample data, recorded in the app" />
    </Stage>
  );
};
