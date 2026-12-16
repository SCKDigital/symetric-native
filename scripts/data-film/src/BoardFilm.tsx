// Animates an App Store artboard exactly as it stands: the headline first,
// then each block from the top down, with bars, tiles and other repeated
// marks arriving in quick succession.
//
// The film reads the board's own markup, so it carries the board's copy and
// numbers and adds none. What it decides is only order and timing:
//   - a "unit" is the smallest block worth revealing on its own
//   - units are ordered by where they sit on the board, top to bottom
//   - a unit inside a card never arrives before the card does
//   - everything has arrived by REVEAL_BY, and the finished board then holds

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as loadDisplay } from '@remotion/google-fonts/DMSans';
import { loadFont as loadText } from '@remotion/google-fonts/Inter';
import { loadFont as loadHand } from '@remotion/google-fonts/Caveat';
import { loadFont as loadPrint } from '@remotion/google-fonts/Roboto';

loadDisplay('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] });
loadText('normal', { weights: ['300', '400', '500', '600', '700'], subsets: ['latin'] });
loadHand('normal', { weights: ['500', '600'], subsets: ['latin'] });
loadPrint('normal', { weights: ['400', '500', '700'], subsets: ['latin'] });

export const BOARD_FRAMES = 240;
const FIRST = 6;
const STEP = 9; // frames between ordinary blocks
const FAST_STEP = 2; // frames between repeated marks (bars, tiles, chips)
const RISE = 14; // frames a block takes to arrive
const REVEAL_BY = 150;
const MAX_DEPTH = 6;
const FAST_GROUP = 5; // this many siblings or more counts as repeated marks

type Unit = { el: HTMLElement; top: number; left: number; fast: boolean; parent: Unit | null; start: number; opacity: number };

const LEAF = new Set(['P', 'SPAN', 'SVG', 'H1', 'H2', 'H3', 'H4', 'IMG', 'BUTTON', 'A', 'LABEL']);

function hasSurface(el: HTMLElement) {
  const s = getComputedStyle(el);
  const bg = s.backgroundColor;
  const painted = bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
  return painted || parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none';
}

function buildPlan(root: HTMLElement): Unit[] {
  const units: Unit[] = [];
  // A repeated mark is ordered by where its group sits, then left to right,
  // so a row of bars fills from the left whatever each bar's height.
  const add = (el: HTMLElement, fast: boolean, parent: Unit | null, groupTop: number | null = null) => {
    const r = el.getBoundingClientRect();
    const u: Unit = { el, top: groupTop ?? r.top, left: r.left, fast, parent, start: 0, opacity: el.style.opacity === '' ? 1 : parseFloat(el.style.opacity) };
    units.push(u);
    return u;
  };
  const walk = (el: HTMLElement, depth: number, fast: boolean, parent: Unit | null, groupTop: number | null) => {
    const tag = el.tagName.toUpperCase();
    const kids = [...el.children].filter((k) => k instanceof HTMLElement || k instanceof SVGSVGElement) as HTMLElement[];
    // The two-tone headline arrives a line at a time.
    if (tag === 'H1' || tag === 'H2') {
      const lines = kids.filter((k) => k.tagName.toUpperCase() === 'SPAN');
      if (lines.length >= 2) lines.forEach((l) => add(l, false, parent));
      else add(el, fast, parent, groupTop);
      return;
    }
    // A scaled subtree is a phone screen: it arrives whole.
    const scaled = /scale\(/.test(el.style.transform);
    if (LEAF.has(tag) || kids.length === 0 || depth >= MAX_DEPTH || scaled) {
      add(el, fast, parent, groupTop);
      return;
    }
    const self = hasSurface(el) ? add(el, fast, parent, groupTop) : parent;
    const repeated = kids.length >= FAST_GROUP;
    const top = groupTop ?? (repeated ? el.getBoundingClientRect().top : null);
    kids.forEach((k) => walk(k, depth + 1, repeated || fast, self, top));
  };
  [...root.children].forEach((k) => walk(k as HTMLElement, 1, false, null, null));

  // Top to bottom in rows, left to right within a row.
  const row = (u: Unit) => Math.round(u.top / 24);
  units.sort((a, b) => row(a) - row(b) || a.left - b.left);
  let t = FIRST;
  for (const u of units) {
    u.start = t;
    t += u.fast ? FAST_STEP : STEP;
  }
  // Nothing arrives before the card it sits in.
  for (let pass = 0; pass < MAX_DEPTH; pass++) for (const u of units) if (u.parent && u.start < u.parent.start + 3) u.start = u.parent.start + 3;
  const last = Math.max(...units.map((u) => u.start));
  if (last > REVEAL_BY - RISE) for (const u of units) u.start = FIRST + ((u.start - FIRST) * (REVEAL_BY - RISE - FIRST)) / (last - FIRST);
  return units;
}

// Ease out, never bounce.
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function apply(units: Unit[], frame: number) {
  for (const u of units) {
    const p = ease((frame - u.start) / RISE);
    u.el.style.opacity = String(u.opacity * p);
    // `translate` is its own property, so a board's own transform (a tilt, a
    // scale) is left exactly as it was.
    u.el.style.translate = `0 ${((1 - p) * (u.fast ? 14 : 28)).toFixed(2)}px`;
  }
}

export const BoardFilm = ({ html, boardWidth, boardHeight }: { html: string; boardWidth: number; boardHeight: number }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const host = useRef<HTMLDivElement>(null);
  const plan = useRef<Unit[] | null>(null);
  const latest = useRef(frame);
  latest.current = frame;
  const [handle] = useState(() => delayRender('measuring the board'));
  const markup = useMemo(() => ({ __html: html }), [html]);
  const scale = Math.min(width / boardWidth, height / boardHeight);

  useLayoutEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled || !host.current) return;
      const root = host.current.firstElementChild as HTMLElement;
      plan.current = buildPlan(root);
      apply(plan.current, latest.current);
      continueRender(handle);
    });
    return () => {
      cancelled = true;
    };
  }, [handle]);

  useLayoutEffect(() => {
    if (plan.current) apply(plan.current, frame);
  }, [frame]);

  // The board is fitted by height and centred; the margin either side takes
  // the board's own ground colour.
  return (
    <AbsoluteFill style={{ backgroundColor: '#0a0c12' }}>
      <div ref={host} style={{ position: 'absolute', left: (width - boardWidth * scale) / 2, top: (height - boardHeight * scale) / 2, width: boardWidth, height: boardHeight, transform: `scale(${scale})`, transformOrigin: 'top left' }} dangerouslySetInnerHTML={markup} />
    </AbsoluteFill>
  );
};
