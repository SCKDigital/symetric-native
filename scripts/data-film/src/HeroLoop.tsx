// The check-in recording on its own, for the phone in the website's hero.
//
// Same recording as CheckIn (record-checkin.mjs), played at the speed it
// happened, with the finger dot and nothing else: the site draws the phone
// frame and says "Sample data" under it, so the video carries neither.
//
// It loops on the page. The recording starts on Today with a check-in due and
// ends on Today after it, so the last second fades back into the first frame
// and the join doesn't jump.

import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import rec from './checkin.generated.json';
import { Finger } from './CheckIn';
import { BG } from './kit';

// The recording is 390 x 844 points. 1.6x gives 624 x 1350: sharp at the
// site's 312px-wide phone screen on a 2x display, and a small file.
export const HERO_SCALE = 1.6;
export const HERO_W = Math.round(rec.width * HERO_SCALE);
export const HERO_H = Math.round(rec.height * HERO_SCALE);

const FPS = 30;
const LEAD = 30; // frames on the due check-in before the finger moves
const HOLD = 60; // frames on Today afterwards, before fading back
const FADE = 15; // frames of that hold spent fading into the first frame
// The app's "Logged" confirmation (marks.logged to marks.home, about 1.5s) is
// a mostly empty screen; in a small looping hero it read as a black gap. It
// plays at SKIP x speed here. Everything up to Done, the check-in itself, stays
// at the speed it happened, since that speed is the claim.
const SKIP = 3;
const A = rec.marks.logged;
const B = rec.marks.home;
const SHORT = (B - A) / SKIP;
const PLAYED = rec.length - (B - A) + SHORT; // ms of recording time on screen
/** Recording time for `ms` of playing time. */
const recTime = (ms: number) => (ms < A ? ms : ms < A + SHORT ? A + (ms - A) * SKIP : ms + (B - A) - SHORT);

export const HERO_LOOP_FRAMES = LEAD + Math.ceil((PLAYED / 1000) * FPS) + HOLD;

const shotAt = (ms: number) => [...rec.frames].reverse().find((f) => f.t <= ms) ?? rec.frames[0];

export const HeroLoop = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  if (rec.frames.length === 0) throw new Error('No recording: run `npm run record:checkin` first');

  const ms = recTime(Math.min(PLAYED, Math.max(0, ((frame - LEAD) / fps) * 1000)));
  const shot = shotAt(ms);
  // The join: over the last FADE frames the screen dips to the background and
  // comes back up on the first frame. (A straight cross-fade lays two Today
  // screens on top of each other, which reads as a glitch.)
  const t = Math.max(0, (frame - (durationInFrames - FADE)) / FADE);
  const half = t < 0.5 ? t * 2 : (1 - t) * 2; // 0 → 1 → 0
  const dip = 1 - (1 - half) * (1 - half); // eases out, like every move in these films
  const img = { width: HERO_W, height: HERO_H, display: 'block', position: 'absolute' as const, inset: 0 };

  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <Img src={staticFile(`checkin/${(t >= 0.5 ? rec.frames[0] : shot).file}`)} style={img} />
      <Finger ms={frame < LEAD ? -1e6 : ms} scale={HERO_SCALE} />
      {t > 0 && <AbsoluteFill style={{ backgroundColor: BG, opacity: dip }} />}
    </AbsoluteFill>
  );
};
