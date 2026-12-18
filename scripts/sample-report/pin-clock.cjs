// Holds the clock at the sample data's anchor, so the sample report can be
// rebuilt for a change to the report without moving Aisha's 90 days.
//
// Aisha's data is dated relative to "now" (aisha-data.ts), so a plain rebuild
// re-anchors the 90 days to today. The story is the same but the dates move,
// and with them some findings: the homepage quotes three findings and the
// evidence pages are drawn from the same data, so they stop matching.
//
// Preloaded through NODE_OPTIONS, which also reaches the generator's child
// node process:
//
//   NODE_OPTIONS="--require ./scripts/sample-report/pin-clock.cjs" \
//     node scripts/sample-report/build.mjs
//
// The anchor is the moment the committed data was built: `builtFor` in
// src/lib/demo/aisha-tables.json (2026-11-14), at 12:53 AEDT. The clock still
// runs forward from there, so time-based code behaves normally. Change
// ANCHOR only when the data is deliberately re-anchored (see README.md).

const RealDate = Date;
const ANCHOR = new RealDate('2026-11-14T12:53:00+11:00').getTime();
const offset = RealDate.now() - ANCHOR;

class PinnedDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(RealDate.now() - offset);
    else super(...args);
  }
  static now() {
    return RealDate.now() - offset;
  }
}

globalThis.Date = PinnedDate;
