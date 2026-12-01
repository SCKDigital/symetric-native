// Five variants of each "For Aisha" card (A1 to A7), 35 boards in all.
//
// Same logic as the Marketing options canvas, where six boards were all cut
// from the one Insights screen (https://claude.ai/artifact/MxZquZNHPUwRXFk4UjC5JL):
// each variant keeps the card's feature and argues a slightly different
// benefit of it, in a different picture -- a chart, a note, a number, a pair,
// a page. These are marketing boards, not true screens.
//
// Each set leads with a different measurement so the page is not seven
// sensory-overwhelm stories:
//   A1 Appointment  Anxiety            A5 Choose  Dizziness (body)
//   A2 Moment       Energy             A6 Change  Joint instability (body)
//   A3 Patterns     Concentration      A7 Price   Sensory overwhelm
//   A4 Miss         Mood
//
// Rules kept from docs/marketing-visuals.md: a colour names a measurement and
// is never decoration; every figure is computed below from the sample tables
// (src/lib/demo/aisha-tables.json) and shown with its count; "Sample data"
// stays on any board that shows data; no condition names, verdicts or streaks.
import { readFileSync } from 'node:fs';

export function buildVariants(k) {
  const { dcPage, hl, logo, GROUND, TEXT, FONT, DISPLAY, DOMAIN, BODY_COLOR, FILL, ON_FILL, ACCENT, SLATE_TILE } = k;

  // == Numbers ================================================================
  const { tables: t } = JSON.parse(readFileSync(new URL('../../src/lib/demo/aisha-tables.json', import.meta.url), 'utf8'));
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const r1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
  const f1 = (x) => x.toFixed(1);
  const signed = (x) => (x < 0 ? '−' : '+') + f1(Math.abs(x));
  const need = (v, what) => { if (v === undefined || v === null || v === false) throw new Error('sample data no longer has: ' + what); return v; };
  const DAY = 86400000;
  const utc = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const iso = (x) => new Date(x).toISOString().slice(0, 10);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  const dm = (s) => `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]}`;
  const wdOf = (s) => new Date(utc(s)).getUTCDay();
  const wdm = (s) => `${WD[wdOf(s)]} ${dm(s)}`;
  const clock = (ts) => { const h = +ts.slice(11, 13); return `${((h + 11) % 12) + 1}:${ts.slice(14, 16)} ${h < 12 ? 'am' : 'pm'}`; };
  const hourOf = (ts) => +ts.slice(11, 13) + +ts.slice(14, 16) / 60;
  const num = (v) => typeof v === 'number';

  const MIND = t.check_in_settings[0].active_domains;
  const done = t.check_ins.filter((c) => c.status === 'completed');
  const dates = t.check_ins.map((c) => c.scheduled_date).sort();
  const first = utc(dates[0]), last = utc(dates[dates.length - 1]);
  const days = [];
  for (let x = first; x <= last; x += DAY) {
    const date = iso(x);
    const rows = done.filter((c) => c.scheduled_date === date).sort((a, b) => (a.completed_at < b.completed_at ? -1 : 1));
    const s = {};
    for (const m of MIND) s[m] = r1(mean(rows.map((r) => r[m]).filter(num)));
    days.push({ date, wd: wdOf(date), n: rows.length, rows, s, b: t.body_checkins.find((b) => b.entry_date === date) ?? null });
  }
  const TOTAL = { scheduled: t.check_ins.length, done: done.length, missed: t.check_ins.length - done.length, days: days.length, logged: days.filter((d) => d.n).length };
  const SPAN = `${dm(days[0].date)} to ${dm(days[days.length - 1].date)}`;
  const baseline = (d) => need(t.baselines.find((b) => b.is_current && b.domain === d), 'baseline ' + d).baseline_score;
  const latestOf = (rows) => { const w = rows.map((r) => r.window_end ?? r.detection_window_end).sort().pop(); return rows.filter((r) => (r.window_end ?? r.detection_window_end) === w); };
  const month = days.slice(-30);

  // A1 -- anxiety: the detector's own longest run above baseline.
  const run = need(t.detected_clusters.filter((c) => c.cluster_type === 'sustained_deviation' && c.direction === 'elevated' && c.domains_involved.includes('anxiety')).sort((a, b) => b.severity_score - a.severity_score)[0], 'an anxiety run');
  const runDays = Math.round((utc(run.end_date) - utc(run.start_date)) / DAY) + 1;
  const inRun = (d) => d.date >= run.start_date && d.date <= run.end_date;
  const runWindow = days.filter((d) => utc(d.date) >= utc(run.start_date) - 14 * DAY && utc(d.date) <= utc(run.end_date) + 14 * DAY);
  const letterNote = need(done.find((c) => c.notes && c.scheduled_date < run.start_date && utc(run.start_date) - utc(c.scheduled_date) <= 2 * DAY), 'a note just before the run');
  const appt = need(t.appointments[0], 'an appointment');
  const questions = [...t.prepare_questions].sort((a, b) => a.sort_order - b.sort_order);
  const daysToAppt = Math.round((utc(appt.appointment_date) - utc(letterNote.scheduled_date)) / DAY);

  // A2 -- energy: one day with three check-ins where the evening alone would
  // have hidden the morning; and the detector's time-of-day averages.
  const swing = need(days.filter((d) => d.n === 3 && d.rows[0].energy < d.rows[2].energy && d.rows[0].energy <= d.rows[1].energy)
    .sort((a, b) => (b.rows[2].energy - b.rows[0].energy) - (a.rows[2].energy - a.rows[0].energy))[0], 'a day whose energy rose');
  const circ = need(latestOf(t.circadian_patterns).find((r) => r.domain === 'energy'), 'energy by time of day');
  const blocks = [['Morning', circ.morning_avg, circ.morning_count], ['Midday', circ.midday_avg, circ.midday_count], ['Afternoon', circ.afternoon_avg, circ.afternoon_count], ['Evening', circ.evening_avg, circ.evening_count]].filter((b) => b[2] > 0);
  const lowBlock = blocks.reduce((a, b) => (b[1] < a[1] ? b : a)), highBlock = blocks.reduce((a, b) => (b[1] > a[1] ? b : a));
  const minutes = Math.round((TOTAL.done * 20) / 60);
  const contextNote = need([...done].reverse().find((c) => c.notes && c.scheduled_date > run.end_date), 'a later context note');

  // A3 -- concentration: sleep, and the pairs the detector found.
  const sleepC = need(latestOf(t.sleep_symptom_connections).find((r) => r.domain === 'concentration' && r.affected_by_sleep), 'concentration x sleep');
  const conns = latestOf(t.domain_connections);
  const pair = (a, b) => need(conns.find((r) => (r.domain_a === a && r.domain_b === b) || (r.domain_a === b && r.domain_b === a)), `pair ${a} x ${b}`);
  const pCE = pair('concentration', 'energy'), pBC = pair('brain_fog', 'concentration'), pJP = pair('joint_instability', 'pain_mechanical');
  need(pCE.moves_together && !pBC.moves_together && pJP.moves_together, 'the pair directions these boards describe');

  // A4 -- mood: gaps.
  const monthMissed = month.filter((d) => !d.n).length;
  const monthMood = month.filter((d) => d.n).map((d) => d.s.mood);
  const weeks = [];
  for (let i = days.findIndex((d) => d.wd === 1); i + 7 <= days.length; i += 7) {
    const w = days.slice(i, i + 7);
    weeks.push({ from: w[0].date, done: w.reduce((a, d) => a + d.n, 0), scheduled: t.check_ins.filter((c) => c.scheduled_date >= w[0].date && c.scheduled_date <= w[6].date).length, mood: r1(mean(w.filter((d) => d.n).map((d) => d.s.mood))) });
  }
  const thin = weeks.reduce((a, b) => (b.done < a.done ? b : a));
  const blankIdx = days.findIndex((d, i) => !d.n && i > 50 && days[i + 1] && !days[i + 1].n);
  const blankRows = days.slice(need(blankIdx > 1 && blankIdx, 'two blank days in a row') - 2, blankIdx + 4).reverse();

  // A5 -- dizziness: morning against evening, as the report counts it.
  const both = days.filter((d) => d.b && num(d.b.morning_orthostatic) && num(d.b.orthostatic));
  const dizzy = { total: both.length, held: both.filter((d) => d.b.morning_orthostatic > d.b.orthostatic).length, am: r1(mean(both.map((d) => d.b.morning_orthostatic))), pm: r1(mean(both.map((d) => d.b.orthostatic))) };
  const lastBody = need([...days].reverse().find((d) => d.b && num(d.b.morning_fatigue) && num(d.b.morning_pain_mechanical) && num(d.b.morning_orthostatic)), 'a morning body check-in');

  // A6 -- joint instability around the physio marker, read by the app's own
  // rule (src/lib/detection/intervention-impact.ts): windows of 14, 7, 21 days,
  // the marker day itself in neither, at least 7 logged days and 5 scores each
  // side, and a change of 1.5 points or more.
  const physio = need(t.intervention_markers.find((m) => m.marker_type === 'therapy'), 'a therapy marker');
  const eventMarkers = t.intervention_markers.filter((m) => ['medication', 'therapy', 'life_event'].includes(m.marker_type)).sort((a, b) => (a.marker_date < b.marker_date ? -1 : 1));
  let joint = null;
  for (const w of [14, 7, 21]) {
    const m0 = utc(physio.marker_date);
    const logged = (d) => d.n > 0 || d.b;
    const bef = days.filter((d) => utc(d.date) >= m0 - w * DAY && utc(d.date) < m0 && logged(d));
    const aft = days.filter((d) => utc(d.date) > m0 && utc(d.date) <= m0 + w * DAY && logged(d));
    const bs = bef.filter((d) => d.b && num(d.b.joint_instability)).map((d) => d.b.joint_instability);
    const as = aft.filter((d) => d.b && num(d.b.joint_instability)).map((d) => d.b.joint_instability);
    if (bef.length < 7 || aft.length < 7 || bs.length < 5 || as.length < 5) continue;
    const change = mean(as) - mean(bs);
    if (Math.abs(change) < 1.5) continue;
    joint = { w, before: mean(bs), after: mean(as), change, befDays: bef.length, aftDays: aft.length, from: iso(m0 - w * DAY), to: iso(Math.min(m0 + w * DAY, last)) };
    break;
  }
  need(joint, 'a readable joint-instability change after the therapy marker');
  // As interventionImpactFindings words it: a window that hasn't closed by
  // the last day of data says "since", not "in the N days after".
  const jointOpen = utc(physio.marker_date) + joint.w * DAY > last;
  const jointSpan = jointOpen ? 'since' : `in the ${joint.w} days after`;
  const jointSentence = `${hl('Joint instability', BODY_COLOR)} ${joint.change < 0 ? 'decreased' : 'increased'} by ${f1(Math.abs(joint.change))} points ${jointSpan} ${physio.label}.`;
  const jointEvidence = `${joint.befDays} logged days before · ${joint.aftDays} after`;

  // A7 -- sensory overwhelm across the last 28 days, the length of the guarantee.
  const four = days.slice(-28);
  const sens = (() => {
    const by = [0, 1, 2, 3, 4, 5, 6].map((w) => mean(four.filter((d) => d.wd === w && d.n).map((d) => d.s.sensory_sensitivity)));
    const peak = by.indexOf(Math.max(...by));
    const on = four.filter((d) => d.wd === peak && d.n).map((d) => d.s.sensory_sensitivity), off = four.filter((d) => d.wd !== peak && d.n).map((d) => d.s.sensory_sensitivity);
    const wk = new Map();
    for (const d of four) { if (!d.n) continue; const mon = utc(d.date) - ((d.wd + 6) % 7) * DAY; if (!wk.has(mon)) wk.set(mon, { on: null, off: [] }); if (d.wd === peak) wk.get(mon).on = d.s.sensory_sensitivity; else wk.get(mon).off.push(d.s.sensory_sensitivity); }
    let total = 0, held = 0;
    for (const w of wk.values()) { if (w.on === null || !w.off.length) continue; total++; if (w.on > mean(w.off)) held++; }
    return { peak, gap: r1(mean(on) - mean(off)), held, total, name: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][peak] };
  })();

  // == Drawing kit ============================================================
  const C = { anxiety: DOMAIN.anxiety, energy: DOMAIN.energy, conc: DOMAIN.concentration, mood: DOMAIN.mood, sens: DOMAIN.sensory_sensitivity, body: BODY_COLOR };
  const MUTE = '#8892A4', DIM = '#6b7a99', SOFT = '#cdd3df', IDLE = '#2a3040', LINE = '#1e2533', RULE = '#232a38';
  const NUMS = 'font-variant-numeric: tabular-nums;';
  const HAND = "'Caveat', cursive";
  const CAVEAT = '&amp;family=Caveat:wght@500;600';
  const ROOT = `width: 1290px; height: 2796px; box-sizing: border-box; background: ${GROUND}; position: relative; overflow: hidden; font-family: ${FONT}; color: ${TEXT};`;
  const bar = (c) => `<span style="display: block; width: 96px; height: 10px; border-radius: 5px; background: ${c};"></span>`;
  const cap = (text, right = '') => `<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 24px;"><p style="margin: 0; font-size: 26px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: #8892a4;">${text}</p>${right ? `<p style="margin: 0; font-size: 26px; color: ${DIM}; white-space: nowrap;">${right}</p>` : ''}</div>`;
  const panel = (inner, pad = '56px 64px 52px') => `<div style="box-sizing: border-box; background: #11141b; border: 2px solid ${LINE}; border-radius: 48px; padding: ${pad};">${inner}</div>`;
  const says = (html, label = 'What stands out', small = '') => `<div style="box-sizing: border-box; background: #141820; border: 2px solid ${LINE}; border-radius: 40px; padding: 52px 64px;">${cap(label)}<p style="margin: 26px 0 0; font-size: 50px; line-height: 1.36; color: ${TEXT};">${html}</p>${small ? `<p style="margin: 20px 0 0; font-size: 30px; color: ${DIM};">${small}</p>` : ''}</div>`;
  const SAMPLE = `Sample data · ${TOTAL.done} check-ins over ${TOTAL.days} days`;
  const foot = (grey, white, sample = SAMPLE) => `<div style="position: absolute; left: 96px; right: 96px; bottom: 110px; text-align: center;">
    <p style="margin: 0; font-size: 34px; line-height: 1.45; color: ${MUTE};">${grey}<br><span style="color: ${TEXT};">${white}</span></p>
    ${sample ? `<p style="margin: 34px 0 0; font-size: 26px; color: ${DIM};">${sample}</p>` : ''}
  </div>`;
  const legend = (items) => `<div style="display: flex; gap: 44px; flex-wrap: wrap; margin-top: 36px;">${items.map(([sw, label]) => `<div style="display: flex; align-items: center; gap: 14px;">${sw}<span style="font-size: 28px; color: ${SOFT};">${label}</span></div>`).join('')}</div>`;
  const swatch = (c) => `<span style="width: 32px; height: 32px; border-radius: 8px; background: ${c};"></span>`;
  const hollow = `<span style="width: 32px; height: 32px; box-sizing: border-box; border-radius: 8px; border: 3px dashed #3a4152;"></span>`;

  // The standard board: bar, two-tone headline, a column of pieces, a footer.
  const board = ({ c, grey, white, size = 104, body, footer, fonts = '', gap = 48 }) => dcPage(`<div style="${ROOT} padding: 150px 96px 0; display: flex; flex-direction: column; align-items: center;">
  ${bar(c)}
  <h1 style="margin: 44px 0 0; font-family: ${DISPLAY}; font-size: ${size}px; line-height: 1.04; letter-spacing: -0.04em; font-weight: 700; text-align: center;"><span style="color: ${MUTE};">${grey}</span><br><span style="color: ${TEXT};">${white}</span></h1>
  <div style="flex: 1; margin: 70px 0 330px; width: 1098px; display: flex; flex-direction: column; justify-content: center; gap: ${gap}px;">
${body}
  </div>
  ${footer}
</div>`, fonts);

  // The number poster: one figure, one sentence, one picture underneath.
  const poster = ({ c, big, bigSize = 440, line, sub, body = '', footer }) => dcPage(`<div style="${ROOT}">
  <div style="padding: 170px 110px 0;">
    ${bar(c)}
    <p style="margin: 40px 0 0 -10px; font-family: ${DISPLAY}; font-weight: 700; font-size: ${bigSize}px; line-height: 0.92; letter-spacing: -0.06em; color: ${TEXT}; white-space: nowrap; ${NUMS}">${big}</p>
    <p style="margin: 44px 0 0; font-family: ${DISPLAY}; font-weight: 700; font-size: 76px; line-height: 1.08; letter-spacing: -0.035em; color: ${TEXT};">${line}</p>
    <p style="margin: 40px 0 0; font-size: 38px; line-height: 1.45; color: ${MUTE}; max-width: 980px;">${sub}</p>
  </div>
  <div style="position: absolute; left: 96px; right: 96px; top: 1420px;">${body}</div>
  ${footer}
</div>`);

  // Vertical bars. items: { k, v, on, tag, sub }.
  const bars = ({ items, c, h = 760, w = 150, max = Math.max(...items.map((i) => i.v)) * 1.12 }) => `<div style="margin-top: 40px; height: ${h}px; display: flex; align-items: flex-end; justify-content: space-around; border-bottom: 2px solid ${RULE};">
      ${items.map((i) => `<div style="width: ${w}px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 18px;">
        ${i.tag ? `<span style="padding: 10px 18px; border-radius: 14px; background: #141820; border: 2px solid #3a4152; font-family: ${DISPLAY}; font-weight: 700; font-size: 36px; color: ${TEXT}; white-space: nowrap;">${i.tag}</span>` : ''}
        <span style="font-size: 34px; font-weight: 600; color: ${i.on ? TEXT : DIM}; ${NUMS}">${f1(i.v)}</span>
        <div style="width: ${w}px; height: ${Math.round((i.v / max) * (h - 150))}px; border-radius: 20px 20px 6px 6px; background: ${i.on ? c : IDLE};"></div>
      </div>`).join('\n      ')}
    </div>
    <div style="display: flex; justify-content: space-around; margin-top: 22px;">
      ${items.map((i) => `<div style="width: ${w + 120}px; text-align: center;"><p style="margin: 0; font-size: 32px; font-weight: 600; color: ${i.on ? TEXT : DIM};">${i.k}</p>${i.sub ? `<p style="margin: 6px 0 0; font-size: 26px; color: ${DIM};">${i.sub}</p>` : ''}</div>`).join('')}
    </div>`;

  // Thin daily bars with an optional baseline and marker. vals: number | null.
  const dailyBars = ({ list, value, lit, c, h = 620, base = null, baseLabel = '', marker = null }) => {
    const n = list.length, W = 970, gapW = n > 40 ? 7 : 8;
    const bw = Math.floor((W - (n - 1) * gapW) / n);
    const step = bw + gapW;
    return `<div style="margin-top: 40px; position: relative; width: ${W}px; height: ${h}px; border-bottom: 2px solid ${RULE};">
      ${base === null ? '' : `<div style="position: absolute; left: 0; right: 0; bottom: ${Math.round((base / 10) * h)}px; border-top: 3px dashed #3a4152;"></div><span style="position: absolute; right: 0; bottom: ${Math.round((base / 10) * h) + 12}px; font-size: 26px; color: ${DIM}; background: #11141b; padding-left: 12px;">${baseLabel}</span>`}
      ${list.map((d, i) => { const v = value(d); return v === null || v === undefined
        ? `<span style="position: absolute; left: ${i * step}px; bottom: 0; width: ${bw}px; height: 10px; box-sizing: border-box; border: 2px dashed #3a4152; border-bottom: 0; border-radius: 4px 4px 0 0;"></span>`
        : `<span style="position: absolute; left: ${i * step}px; bottom: 0; width: ${bw}px; height: ${Math.round((v / 10) * h)}px; border-radius: ${Math.min(8, bw / 2)}px ${Math.min(8, bw / 2)}px 2px 2px; background: ${lit(d) ? c : IDLE};"></span>`; }).join('')}
      ${marker === null ? '' : `<div style="position: absolute; left: ${marker.i * step + bw / 2 - 2}px; top: -22px; bottom: 0; width: 4px; background: ${TEXT};"></div><span style="position: absolute; left: ${Math.round(Math.max(0, Math.min(marker.i * step + bw / 2 - (marker.label.length * 15 + 44) / 2, W - (marker.label.length * 15 + 44))))}px; top: -84px; padding: 12px 20px; border-radius: 16px; background: #141820; border: 2px solid #3a4152; font-size: 28px; font-weight: 500; color: ${TEXT}; white-space: nowrap;">${marker.label}</span>`}
    </div>
    <div style="display: flex; justify-content: space-between; margin-top: 20px;"><span style="font-size: 28px; color: ${DIM};">${dm(list[0].date)}</span><span style="font-size: 28px; color: ${DIM};">${dm(list[n - 1].date)}</span></div>`;
  };

  // A Monday-first month of cells, each with a small bar. Missing days dashed.
  const monthGrid = ({ list, value, lit, c, cellH = 160 }) => {
    const lead = (list[0].wd + 6) % 7;
    const blank = `<div style="height: ${cellH}px;"></div>`;
    const cells = [...Array(lead).fill(blank), ...list.map((d) => {
      const v = value(d), on = lit(d);
      return v === null
        ? `<div style="height: ${cellH}px; box-sizing: border-box; border-radius: 22px; border: 3px dashed #2f3646; position: relative;"><span style="position: absolute; top: 14px; left: 16px; font-size: 24px; font-weight: 500; color: #4a5568;">${+d.date.slice(8, 10)}</span></div>`
        : `<div style="height: ${cellH}px; box-sizing: border-box; border-radius: 22px; position: relative; overflow: hidden; background: #141820; border: 2px solid ${LINE};"><span style="position: absolute; top: 14px; left: 16px; font-size: 24px; font-weight: 500; color: ${on ? TEXT : DIM};">${+d.date.slice(8, 10)}</span><div style="position: absolute; left: 16px; right: 16px; bottom: 14px; height: ${Math.round(v * (cellH - 64) / 10)}px; border-radius: 10px; background: ${on ? c : '#2f3646'};"></div></div>`;
    })];
    return `<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 16px; margin: 36px 0 16px;">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span style="text-align: center; font-size: 28px; font-weight: 600; color: ${DIM};">${x}</span>`).join('')}</div>
    <div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 16px;">${cells.join('')}</div>`;
  };

  // Ninety days as a quilt: one column per week (Monday at the top), the
  // colour's strength is the day's average, a hollow cell is a day with no
  // check-in. The colour still names the one measurement.
  const quilt = ({ value, c, width = 1000 }) => {
    const lead = (days[0].wd + 6) % 7;
    const cols = Math.ceil((lead + days.length) / 7), g = 10;
    const cell = Math.floor((width - (cols - 1) * g) / cols);
    const slots = [...Array(lead).fill(null), ...days];
    const cellHtml = (d) => {
      if (!d) return `<span style="width: ${cell}px; height: ${cell}px;"></span>`;
      const v = value(d);
      return v === null
        ? `<span style="width: ${cell}px; height: ${cell}px; box-sizing: border-box; border-radius: 12px; border: 3px dashed #2f3646;"></span>`
        : `<span style="width: ${cell}px; height: ${cell}px; border-radius: 12px; background: ${c}; opacity: ${(0.16 + 0.84 * (v - 1) / 9).toFixed(2)};"></span>`;
    };
    return `<div style="display: grid; grid-template-rows: repeat(7, ${cell}px); grid-auto-flow: column; grid-auto-columns: ${cell}px; gap: ${g}px; justify-content: center;">${slots.map(cellHtml).join('')}</div>`;
  };

  // A line chart. series: [{ vals, c }]: a dot per day with a check-in, the
  // line joining them straight across any day without one.
  const lines = ({ series, n, w = 970, h = 600, min = 1, max = 10 }) => {
    const px = (i) => 14 + (i * (w - 28)) / (n - 1), py = (v) => h - 14 - ((v - min) / (max - min)) * (h - 28);
    const one = ({ vals, c }) => {
      const pts = []; vals.forEach((v, i) => { if (v !== null) pts.push([px(i).toFixed(1), py(v).toFixed(1)]); });
      return `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"></polyline>` + pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="${c}"></circle>`).join('');
    };
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="display: block; margin-top: 40px; border-bottom: 2px solid ${RULE};">${[2, 4, 6, 8].map((v) => `<line x1="0" x2="${w}" y1="${py(v)}" y2="${py(v)}" stroke="#171b24" stroke-width="2"></line>`).join('')}${series.map(one).join('')}</svg>`;
  };

  // A handwritten note card: the words are a note from the sample data.
  const note = (text, meta, rot = -2, width = 900) => `<div style="align-self: center; width: ${width}px; box-sizing: border-box; padding: 44px 52px 38px; background: #141820; border: 2px solid ${LINE}; border-radius: 28px; transform: rotate(${rot}deg); box-shadow: 0 30px 60px rgba(0,0,0,0.45);">
      <p style="margin: 0; font-family: ${HAND}; font-weight: 600; font-size: 72px; line-height: 1.08; color: ${SOFT};">${text}</p>
      <p style="margin: 22px 0 0; font-size: 26px; color: ${DIM};">${meta}</p>
    </div>`;
  const arrowDown = `<div style="display: flex; flex-direction: column; align-items: center; gap: 8px;"><span style="display: block; width: 3px; height: 70px; background: ${IDLE};"></span><svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="${DIM}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 4 22 22 40 4"></polyline></svg></div>`;

  // The app's slider (checkin/domain-slider.tsx), drawn at poster scale.
  const bigSlider = ({ label, value, c, low, high }) => {
    const frac = (value - 1) / 9;
    return `<div style="border-left: 8px solid ${c}; padding-left: 32px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 26px;"><span style="font-size: 40px; color: #cbd5e0;">${label}</span><span style="font-size: 38px; color: ${SOFT}; font-weight: 500; ${NUMS}">${value}</span></div>
        <div style="position: relative; height: 92px;">
          <div style="position: absolute; top: 41px; left: 0; right: 0; height: 10px; border-radius: 5px; background: #2d3748; overflow: hidden;"><div style="height: 100%; width: ${frac * 100}%; background: linear-gradient(90deg, ${FILL}, ${ACCENT}); border-radius: 5px;"></div></div>
          <div style="position: absolute; top: 12px; left: calc(${frac} * (100% - 68px)); width: 68px; height: 68px; border-radius: 50%; background: ${ACCENT}; box-shadow: 0 1px 10px rgba(0,0,0,0.35), 0 8px 20px rgba(0,0,0,0.25);"></div>
        </div>
        <div style="display: flex; justify-content: space-between; margin-top: 8px;"><span style="font-size: 26px; color: ${DIM};">${low}</span><span style="font-size: 26px; color: ${DIM}; text-align: right;">${high}</span></div>
      </div>`;
  };
  const doneButton = `<div style="padding: 34px; border-radius: 28px; background: ${FILL}; text-align: center;"><span style="color: ${ON_FILL}; font-size: 38px; font-weight: 600;">Done</span></div>`;
  const row = (label, value, on = false) => `<div style="background: #141820; border: 2px solid ${on ? '#3a4152' : LINE}; border-radius: 32px; padding: 52px 52px; display: flex; align-items: center; justify-content: space-between; gap: 32px;"><span style="font-size: 42px; color: #b0b8c8;">${label}</span><span style="font-size: 44px; color: ${TEXT}; font-weight: 600; letter-spacing: -0.02em; text-align: right;">${value}</span></div>`;
  const pill = (label, c, strong = false) => `<span style="font-size: 40px; font-weight: 500; padding: 20px 34px; border-radius: 24px; background: ${strong ? tint(c, 0.22) : '#171b25'}; border: 2px solid ${strong ? c : '#2a3040'}; color: ${strong ? TEXT : '#9aa3b5'};">${label}</span>`;
  const tint = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
  const dotOf = (c) => `<span style="width: 22px; height: 22px; border-radius: 11px; background: ${c}; flex-shrink: 0;"></span>`;

  const out = {};
  const rows = [];
  const set = (label, items) => { rows.push({ label, items: items.map(([file, title]) => ({ file, title })) }); };

  // == A1 · Make every appointment count · Anxiety ============================
  const anx = hl('Anxiety', C.anxiety);
  const runSentence = `${anx} sustained above baseline for ${runDays} days, from ${dm(run.start_date)}.`;
  const runBars = (h) => panel(`${cap('Anxiety · daily average', `${dm(runWindow[0].date)} to ${dm(runWindow[runWindow.length - 1].date)}`)}
    ${dailyBars({ list: runWindow, value: (d) => d.s.anxiety, lit: inRun, c: C.anxiety, h, base: baseline('anxiety'), baseLabel: `your usual, ${baseline('anxiety')}` })}`);

  out['V1aWeek.dc.html'] = board({ c: C.anxiety, grey: 'Was it one bad day,', white: 'or a whole week?',
    body: `${runBars(900)}\n${says(runSentence, 'In the report')}`,
    footer: foot('Not &ldquo;I&rsquo;ve been anxious lately.&rdquo;', `${WORDS[runDays] ?? runDays} days, with their dates.`) });

  out['V1bNote.dc.html'] = board({ c: C.anxiety, grey: 'You wrote one line', white: 'the day it started.', fonts: CAVEAT, gap: 40,
    body: `${note(letterNote.notes, `${wdm(letterNote.scheduled_date)} · ${clock(letterNote.completed_at)}`, -2)}
    ${arrowDown}
    ${panel(`${cap('Anxiety · the days that followed')}
      <div style="display: flex; gap: 14px; margin-top: 36px; align-items: flex-end; height: 380px;">${days.filter(inRun).map((d) => `<div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 14px; height: 100%;"><span style="font-size: 30px; font-weight: 600; color: ${TEXT}; ${NUMS}">${d.s.anxiety === null ? '' : f1(d.s.anxiety)}</span><div style="width: 100%; height: ${d.s.anxiety === null ? 0 : Math.round(d.s.anxiety * 28)}px; border-radius: 16px 16px 6px 6px; background: ${C.anxiety};"></div></div>`).join('')}</div>
      <div style="display: flex; gap: 14px; margin-top: 18px;">${days.filter(inRun).map((d) => `<span style="flex: 1; text-align: center; font-size: 26px; color: ${DIM};">${WD[d.wd]} ${+d.date.slice(8, 10)}</span>`).join('')}</div>`)}
    ${says(runSentence, 'In the report')}`,
    footer: foot(`The appointment is ${dm(appt.appointment_date)}, ${daysToAppt} days later.`, 'The note will still be there.') });

  out['V1cNumber.dc.html'] = poster({ c: C.anxiety, big: `${runDays} days`, bigSize: 330,
    line: `of ${anx} above your usual, starting ${dm(run.start_date)}.`,
    sub: 'The kind of detail that&rsquo;s gone by the time the appointment comes round.',
    body: runBars(600),
    footer: foot('You&rsquo;d remember it was a rough patch.', 'This remembers which days.') });

  out['V1dQuestions.dc.html'] = board({ c: C.anxiety, grey: 'Walk in with', white: 'the question ready.', size: 112,
    body: `${panel(`${cap(`Questions for ${dm(appt.appointment_date)}`, `${questions.length} questions`)}
      <div style="display: flex; flex-direction: column; margin-top: 20px;">${questions.map((q, i) => `<div style="display: flex; gap: 28px; align-items: flex-start; padding: 40px 0; ${i ? `border-top: 2px solid ${LINE};` : ''}">
        <span style="width: 64px; height: 64px; flex-shrink: 0; border-radius: 32px; background: ${q.is_priority ? TEXT : 'transparent'}; border: 3px solid ${q.is_priority ? TEXT : '#3a4152'}; box-sizing: border-box; color: ${q.is_priority ? GROUND : SOFT}; font-size: 32px; font-weight: 700; display: flex; align-items: center; justify-content: center;">${i + 1}</span>
        <div><p style="margin: 0; font-size: 46px; line-height: 1.32; color: ${TEXT};">${q.question_text}</p>${q.is_priority ? `<p style="margin: 16px 0 0; font-size: 28px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${MUTE};">Priority</p>` : ''}</div>
      </div>`).join('')}</div>`, '56px 64px 20px')}
    ${says(runSentence, 'Where the first one came from')}`,
    footer: foot('Write it the week it happens.', 'Read it out when it counts.') });

  // The report page as paper: a mock-up of page 1, carrying only lines the
  // sample tables support.
  const paperLine = (main, small, mark = false) => `<div style="padding: 22px 0; border-bottom: 1px solid #D1D0C8;">
        <p style="margin: 0; font-size: 29px; line-height: 1.38; color: #1F2937;">${mark ? `<span style="position: relative; white-space: nowrap;">${main}<svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" style="position: absolute; left: -6px; bottom: -9px; width: calc(100% + 12px); height: 12px; overflow: visible;"><path d="M1,6 C20,2 38,8 58,4 C74,1 88,7 99,3" fill="none" stroke="#27408B" stroke-width="3.5" stroke-linecap="round" vector-effect="non-scaling-stroke"></path></svg></span>` : main}</p>
        <p style="margin: 8px 0 0; font-size: 20px; color: #6B7280;">${small}</p>
      </div>`;
  out['V1ePaper.dc.html'] = dcPage(`<div style="${ROOT}">
  <div style="padding: 150px 96px 0; display: flex; flex-direction: column; align-items: center;">
    ${bar(C.anxiety)}
    <h1 style="margin: 44px 0 0; font-family: ${DISPLAY}; font-size: 116px; line-height: 1.04; letter-spacing: -0.04em; font-weight: 700; text-align: center;"><span style="color: ${MUTE};">Fifteen minutes.</span><br><span style="color: ${TEXT};">One page covers it.</span></h1>
  </div>
  <div style="position: absolute; left: 150px; top: 700px; width: 990px; height: 1290px; box-sizing: border-box; background: #FBFAF6; border-radius: 6px; padding: 60px 68px 0; transform: rotate(-3deg); box-shadow: 0 60px 140px rgba(0,0,0,0.75), 0 8px 24px rgba(0,0,0,0.5); font-family: 'Roboto', Helvetica, Arial, sans-serif; color: #1F2937;">
    <div style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 16px; border-bottom: 2px solid #D1D0C8;">
      <p style="margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.12em; color: #1F2937;">SYMETRIC <span style="font-weight: 400; letter-spacing: 0; color: #6B7280;">· Executive Summary</span></p>
      <p style="margin: 0; font-size: 20px; color: #6B7280;">Page 1</p>
    </div>
    <p style="margin: 34px 0 0; font-size: 58px; font-weight: 700; letter-spacing: -0.01em; color: #1F2937;">${t.profiles[0].report_display_name}</p>
    <p style="margin: 8px 0 0; font-size: 24px; color: #1F2937;">Report period: Last ${TOTAL.days} days</p>
    <p style="margin: 6px 0 0; font-size: 21px; color: #6B7280;">${SPAN} 2026 · ${TOTAL.done} of ${TOTAL.scheduled} check-ins completed (${Math.round((TOTAL.done / TOTAL.scheduled) * 100)}%)</p>
    <p style="margin: 48px 0 6px; font-size: 20px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #6B7280;">Patterns detected this period</p>
    ${paperLine(`Anxiety - sustained above baseline, ${runDays} days from ${dm(run.start_date)}`, `(${run.data_points_used} of ${run.data_points_expected} check-ins in that week)`, true)}
    ${paperLine(`Dizziness tends to be worse first thing than by evening, holding true on ${dizzy.held} of ${dizzy.total} days.`, `(${dizzy.total} days with both a morning and an evening reading)`)}
    ${paperLine(`Concentration runs ${f1(sleepC.difference)} points higher after good sleep than after poor sleep.`, `(${sleepC.sample_size} nights)`)}
    <p style="margin: 48px 0 20px; font-size: 20px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #6B7280;">Patient wants to discuss</p>
    ${questions.map((q, i) => `<div style="display: flex; gap: 18px; align-items: flex-start; margin-bottom: 30px;"><span style="width: 38px; height: 38px; flex-shrink: 0; border-radius: 19px; background: #1F2937; color: #FBFAF6; font-size: 20px; font-weight: 700; display: flex; align-items: center; justify-content: center;">${i + 1}</span><p style="margin: 0; font-size: 28px; line-height: 1.38; color: #1F2937;">${q.question_text}</p></div>`).join('')}
    <p style="position: absolute; left: 68px; right: 68px; bottom: 40px; margin: 0; padding-top: 14px; border-top: 1px solid #D1D0C8; font-size: 17px; color: #6B7280; display: flex; justify-content: space-between;"><span>${SPAN} 2026</span><span>Self-report data · correlation is not causation</span></p>
  </div>
  ${foot(`${TOTAL.done} check-ins, twenty seconds each.`, 'One PDF your clinician can read.', `Sample data · report mock-up`)}
</div>`, '&amp;family=Roboto:wght@400;500;700');

  set('A1 · Appointment · Anxiety', [['V1aWeek.dc.html', 'A1a · A week, on the record'], ['V1bNote.dc.html', 'A1b · The line you wrote'], ['V1cNumber.dc.html', `A1c · ${runDays} days`], ['V1dQuestions.dc.html', 'A1d · The question ready'], ['V1ePaper.dc.html', 'A1e · One page (report mock-up)']]);

  // == A2 · Log it at 11am, not at 9pm · Energy ===============================
  const en = hl('Energy', C.energy);
  const sw = swing.rows.map((r) => ({ t: clock(r.completed_at), h: hourOf(r.completed_at), v: r.energy }));
  const swingChart = (() => {
    const w = 970, h = 820, x = (hr) => 60 + ((hr - 7) / 15) * (w - 120), lo = Math.min(...sw.map((p) => p.v)) - 1.2, hi = Math.max(...sw.map((p) => p.v)) + 1.2, y = (v) => h - 190 - ((v - lo) / (hi - lo)) * (h - 300);
    const eve = sw[sw.length - 1];
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Energy at three times on one day" style="display: block; margin-top: 36px;">
      <line x1="0" x2="${w}" y1="${h - 2}" y2="${h - 2}" stroke="${RULE}" stroke-width="2"></line>
      <line x1="0" x2="${x(eve.h)}" y1="${y(eve.v)}" y2="${y(eve.v)}" stroke="#3a4152" stroke-width="3" stroke-dasharray="10 12"></line>
      <text x="0" y="${y(eve.v) - 22}" font-size="28" fill="${DIM}" font-family="Inter, sans-serif">what the evening alone would say</text>
      <polyline points="${sw.map((p) => `${x(p.h).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}" fill="none" stroke="${C.energy}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></polyline>
      ${sw.map((p) => `<circle cx="${x(p.h).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="26" fill="${GROUND}" stroke="${C.energy}" stroke-width="8"></circle>
      <text x="${x(p.h).toFixed(1)}" y="${(y(p.v) + 96).toFixed(1)}" text-anchor="middle" font-size="64" font-weight="700" fill="${TEXT}" font-family="DM Sans, sans-serif">${p.v}</text>
      <text x="${x(p.h).toFixed(1)}" y="${h - 22}" text-anchor="middle" font-size="30" fill="${DIM}" font-family="Inter, sans-serif">${p.t}</text>`).join('')}
    </svg>`;
  })();
  out['V2aDay.dc.html'] = board({ c: C.energy, grey: `The morning was a ${sw[0].v}.`, white: `By evening you&rsquo;d say ${sw[2].v}.`,
    body: `${panel(`${cap(`Energy · ${wdm(swing.date)}`, '3 check-ins')}${swingChart}`)}
    ${says(`${en} runs lowest in the ${lowBlock[0].toLowerCase()} (${f1(lowBlock[1])}) and highest in the ${highBlock[0].toLowerCase()} (${f1(highBlock[1])}).`, 'By time of day', `${circ.total_checkins} check-ins · ${dm(circ.detection_window_start)} to ${dm(circ.detection_window_end)}`)}`,
    footer: foot('One answer at night flattens the day.', 'Three short ones keep its shape.') });

  out['V2bSlider.dc.html'] = board({ c: C.energy, grey: 'Twenty seconds.', white: 'Then back to your day.',
    body: `<div style="box-sizing: border-box; background: #1e2840; border: 2px solid #3d4f7a; border-radius: 52px; padding: 68px 64px 64px;">
      <p style="font-size: 32px; color: ${ACCENT}; font-weight: 500; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 60px;">Now · Mind check-in</p>
      <div style="display: flex; flex-direction: column; gap: 72px;">
      ${bigSlider({ label: 'Energy', value: sw[0].v, c: C.energy, low: 'Completely drained', high: 'Fully energised' })}
      ${bigSlider({ label: 'Mood', value: swing.rows[0].mood, c: C.mood, low: 'Very low spirits', high: 'Very high spirits' })}
      ${bigSlider({ label: 'Concentration', value: swing.rows[0].concentration, c: C.conc, low: 'Can&rsquo;t focus at all', high: 'Laser focused' })}
      </div>
    </div>
    ${doneButton}`,
    footer: foot('No journalling. Nothing to type.', 'Move the sliders, press Done.', `Sample data · ${wdm(swing.date)}, ${sw[0].t}`) });

  out['V2cBlocks.dc.html'] = board({ c: C.energy, grey: 'Your mornings', white: 'aren&rsquo;t your evenings.', size: 112,
    body: `${panel(`${cap('Energy · average by time of day', `${dm(circ.detection_window_start)} to ${dm(circ.detection_window_end)}`)}
      ${bars({ items: blocks.map((b) => ({ k: b[0], v: b[1], on: true, sub: `${b[2]} check-ins`, tag: b === lowBlock ? 'lowest' : '' })), c: C.energy, h: 980, w: 200 })}`)}
    ${says(`${en} runs lowest in the ${lowBlock[0].toLowerCase()} and highest in the ${highBlock[0].toLowerCase()}, across ${circ.total_checkins} check-ins.`, 'By time of day')}`,
    footer: foot('Ask once a day and you get one number.', 'Ask through the day and you get its shape.') });

  out['V2dNumber.dc.html'] = poster({ c: C.energy, big: `${TOTAL.done}`, bigSize: 500,
    line: `check-ins in ${TOTAL.days} days. Twenty seconds each.`,
    sub: `About ${minutes} minutes, all up. Less than one appointment&rsquo;s wait.`,
    body: panel(`${cap('Energy · day by day', SPAN)}<div style="margin-top: 40px;">${quilt({ value: (d) => (d.n ? d.s.energy : null), c: C.energy, width: 960 })}</div>${legend([[swatch(C.energy), 'Brighter is more energy'], [hollow, 'No check-in']])}`),
    footer: foot('Three months of energy,', 'out of minutes you won&rsquo;t miss.') });

  out['V2eContext.dc.html'] = board({ c: C.energy, grey: 'Add a line', white: 'while it&rsquo;s fresh.', fonts: CAVEAT, gap: 56,
    body: `${panel(`${cap(`Mind check-in · ${wdm(contextNote.scheduled_date)}`, clock(contextNote.completed_at))}
      <div style="display: flex; flex-direction: column; gap: 28px; margin-top: 44px;">${[['Energy', contextNote.energy, C.energy], ['Mood', contextNote.mood, C.mood], ['Anxiety', contextNote.anxiety, C.anxiety]].map(([l, v, c]) => `<div style="display: flex; align-items: center; gap: 28px;"><span style="width: 250px; font-size: 38px; color: #cbd5e0;">${l}</span><div style="flex: 1; height: 16px; border-radius: 8px; background: #232a38;"><div style="width: ${v * 10}%; height: 100%; border-radius: 8px; background: ${c};"></div></div><span style="width: 44px; text-align: right; font-size: 40px; font-weight: 600; color: ${TEXT}; ${NUMS}">${v}</span></div>`).join('')}</div>`)}
    ${note(contextNote.notes, 'Context · optional, up to 200 characters', 2, 980)}`,
    footer: foot('The number says how it was.', 'The line says what was going on.') });

  set('A2 · Moment · Energy', [['V2aDay.dc.html', 'A2a · One day, three answers'], ['V2bSlider.dc.html', 'A2b · Twenty seconds'], ['V2cBlocks.dc.html', 'A2c · Mornings and evenings'], ['V2dNumber.dc.html', `A2d · ${TOTAL.done}`], ['V2eContext.dc.html', 'A2e · Add a line']]);

  // == A3 · Links you'd never spot yourself · Concentration ===================
  const con = hl('Concentration', C.conc);
  const sleepSentence = `${con} runs ${f1(sleepC.difference)} points higher after good sleep than after poor sleep.`;
  const togetherSentence = `Your ${con} and ${en} tend to move together.`;
  out['V3aSleep.dc.html'] = board({ c: C.conc, grey: 'Is it your focus,', white: 'or is it last night?',
    body: `${panel(`${cap('Concentration · the day after', `${dm(sleepC.window_start)} to ${dm(sleepC.window_end)}`)}
      ${bars({ items: [{ k: 'After good sleep', v: sleepC.avg_after_good_sleep, on: true, sub: `${sleepC.good_sleep_count} nights` }, { k: 'After poor sleep', v: sleepC.avg_after_poor_sleep, on: false, sub: `${sleepC.poor_sleep_count} nights`, tag: signed(sleepC.avg_after_poor_sleep - sleepC.avg_after_good_sleep) }], c: C.conc, h: 980, w: 260 })}`)}
    ${says(sleepSentence, 'What stands out', `${sleepC.sample_size} nights`)}`,
    footer: foot('You log sleep in one tap each morning.', 'It lines the two up for you.') });

  const node = (x, y, c, kind, label, w = 360) => `<div style="position: absolute; left: ${x}px; top: ${y}px; width: 150px; height: 150px; box-sizing: border-box; border-radius: 75px; border: 6px solid ${c}; background: ${GROUND}; display: flex; align-items: center; justify-content: center;"><span style="width: 48px; height: 48px; border-radius: 24px; background: ${c};"></span></div>
  <div style="position: absolute; left: ${x + 75 - w / 2}px; top: ${y + 170}px; width: ${w}px; text-align: center;"><p style="margin: 0; font-size: 22px; font-weight: 600; letter-spacing: 0.14em; color: ${DIM};">${kind}</p><p style="margin: 6px 0 0; font-size: 42px; font-weight: 600; color: ${TEXT};">${label}</p></div>`;
  const link = (y, deg, dashed) => `<span style="position: absolute; left: 300px; top: ${y}px; width: 695px; ${dashed ? 'height: 0; border-top: 5px dashed #2f3646;' : 'height: 4px; background: #2f3646;'} transform-origin: 0 50%; transform: rotate(${deg}deg);"></span>`;
  const linkTag = (y, text) => `<span style="position: absolute; left: 645px; top: ${y}px; transform: translate(-50%, -50%); padding: 14px 28px; border-radius: 16px; background: #141820; border: 2px solid ${RULE}; font-size: 30px; font-weight: 500; color: ${SOFT}; white-space: nowrap;">${text}</span>`;
  out['V3bPairs.dc.html'] = dcPage(`<div style="${ROOT}">
  <div style="padding: 150px 96px 0; display: flex; flex-direction: column; align-items: center;">
    ${bar(C.conc)}
    <h1 style="margin: 44px 0 0; font-family: ${DISPLAY}; font-size: 112px; line-height: 1.02; letter-spacing: -0.04em; font-weight: 700; text-align: center;"><span style="color: ${MUTE};">Some things</span><br><span style="color: ${TEXT};">travel in pairs.</span></h1>
  </div>
  ${link(818, 6.61, false)}${link(1378, -6.61, true)}${link(1858, 6.61, false)}
  ${linkTag(860, `move together · ${pCE.sample_size} check-ins`)}${linkTag(1340, `move opposite ways · ${pBC.sample_size} days`)}${linkTag(1900, `move together · ${pJP.sample_size} days`)}
  ${node(225, 745, C.conc, 'MIND', 'Concentration')}${node(915, 825, C.energy, 'MIND', 'Energy')}
  ${node(225, 1305, C.body, 'BODY', 'Brain fog')}${node(915, 1225, C.conc, 'MIND', 'Concentration')}
  ${node(225, 1785, C.body, 'BODY', 'Joint instability', 400)}${node(915, 1865, C.body, 'BODY', 'Joint &amp; muscle pain', 440)}
  <div style="position: absolute; left: 96px; right: 96px; bottom: 150px; text-align: center;">
    <p style="margin: 0; font-family: ${DISPLAY}; font-size: 72px; line-height: 1.1; letter-spacing: -0.03em; font-weight: 700; color: ${TEXT};">No labels. No verdicts.</p>
    <p style="margin: 28px 0 0; font-size: 38px; line-height: 1.45; color: ${MUTE};">Just what moved with what,<br>found in your own check-ins.</p>
    <p style="margin: 34px 0 0; font-size: 26px; color: ${DIM};">Sample data · ${dm(pCE.window_start)} to ${dm(pCE.window_end)}</p>
  </div>
</div>`);

  out['V3cNumber.dc.html'] = poster({ c: C.conc, big: signed(sleepC.avg_after_poor_sleep - sleepC.avg_after_good_sleep), bigSize: 500,
    line: `points of ${hl('concentration', C.conc)} after a poor night&rsquo;s sleep.`,
    sub: `${f1(sleepC.avg_after_good_sleep)} after a good night, ${f1(sleepC.avg_after_poor_sleep)} after a poor one. ${sleepC.sample_size} nights.`,
    body: panel(`${cap('Concentration · last 31 days', `${dm(days[days.length - 31].date)} to ${dm(days[days.length - 1].date)}`)}${dailyBars({ list: days.slice(-31), value: (d) => (d.n ? d.s.concentration : null), lit: () => true, c: C.conc, h: 440 })}`),
    footer: foot('You&rsquo;d blame yourself for the bad days.', 'The check-ins point at the night before.') });

  out['V3dLines.dc.html'] = board({ c: C.conc, grey: 'Two lines.', white: 'One shape.', size: 124,
    body: `${panel(`${cap('Last 31 days · daily average', `${dm(days[days.length - 31].date)} to ${dm(days[days.length - 1].date)}`)}
      ${lines({ n: 31, h: 900, series: [{ vals: days.slice(-31).map((d) => (d.n ? d.s.energy : null)), c: C.energy }, { vals: days.slice(-31).map((d) => (d.n ? d.s.concentration : null)), c: C.conc }] })}
      ${legend([[swatch(C.conc), 'Concentration'], [swatch(C.energy), 'Energy']])}`)}
    ${says(togetherSentence, 'What stands out', `${pCE.sample_size} check-ins`)}`,
    footer: foot('You feel each of them on the day.', 'You never see both side by side.') });

  out['V3eWords.dc.html'] = board({ c: C.conc, grey: 'It says what moved.', white: 'Not what it means.', gap: 32,
    body: `${[togetherSentence, sleepSentence, `When ${hl('Brain fog', C.body)} rises, ${con} tends to fall.`].map((s) => `<div style="box-sizing: border-box; background: #141820; border: 2px solid ${LINE}; border-radius: 40px; padding: 60px 64px;"><p style="margin: 0; font-size: 54px; line-height: 1.32; color: ${TEXT};">${s}</p></div>`).join('\n')}
    <p style="margin: 24px 0 0; font-size: 38px; line-height: 1.45; color: ${MUTE}; text-align: center;">Observations from your own check-ins,<br>not conclusions.</p>`,
    footer: foot('No labels. No scores. No diagnosis.', 'Something concrete to take to someone who can.') });

  set('A3 · Patterns · Concentration', [['V3aSleep.dc.html', 'A3a · Or is it last night?'], ['V3bPairs.dc.html', 'A3b · Travel in pairs'], ['V3cNumber.dc.html', `A3c · ${signed(sleepC.avg_after_poor_sleep - sleepC.avg_after_good_sleep)}`], ['V3dLines.dc.html', 'A3d · Two lines, one shape'], ['V3eWords.dc.html', 'A3e · What moved, not what it means']]);

  // == A4 · Miss a week. Nothing breaks · Mood =================================
  const mo = hl('Mood', C.mood);
  out['V4aMonth.dc.html'] = board({ c: C.mood, grey: `${WORDS[monthMissed] ?? monthMissed} days missed.`, white: 'Still a whole month.',
    body: `${panel(`${cap('Mood · daily average', `${dm(month[0].date)} to ${dm(month[29].date)}`)}
      ${monthGrid({ list: month, value: (d) => (d.n ? d.s.mood : null), lit: () => true, c: C.mood })}
      ${legend([[swatch(C.mood), 'A day with a check-in'], [hollow, 'No check-in. Nothing lost.']])}`, '56px 34px 48px')}
    ${says(`${mo} held between ${f1(Math.min(...monthMood))} and ${f1(Math.max(...monthMood))} across the ${monthMood.length} days with a check-in.`, 'Last 30 days')}`,
    footer: foot('No streaks to protect. No guilt for a gap.', 'It works with the days you do log.') });

  out['V4bNumber.dc.html'] = poster({ c: C.mood, big: `${TOTAL.missed}`, bigSize: 520,
    line: `check-ins missed in ${TOTAL.days} days.`,
    sub: `${TOTAL.done} were answered. Every pattern in this set was found in those.`,
    body: panel(`${cap('Every check-in offered', `${TOTAL.scheduled} in ${TOTAL.days} days`)}
      <div style="display: flex; gap: 12px; margin-top: 40px; height: 150px;"><div style="flex: ${TOTAL.done}; border-radius: 24px; background: #cdd3df;"></div><div style="flex: ${TOTAL.missed}; box-sizing: border-box; border-radius: 24px; border: 3px dashed #3a4152;"></div></div>
      <div style="display: flex; gap: 12px; margin-top: 24px;"><p style="flex: ${TOTAL.done}; margin: 0; font-size: 34px; color: ${TEXT};"><span style="font-weight: 600;">${TOTAL.done}</span> answered</p><p style="flex: ${TOTAL.missed}; margin: 0; font-size: 34px; color: ${MUTE};"><span style="font-weight: 600;">${TOTAL.missed}</span> let go</p></div>
      <div style="margin-top: 56px; padding-top: 44px; border-top: 2px solid ${LINE};"><p style="margin: 0; font-size: 40px; line-height: 1.4; color: ${TEXT};">${mo} still averaged ${f1(mean(days.filter((d) => d.n).map((d) => d.s.mood)))} across the ${TOTAL.logged} days with a check-in.</p></div>`),
    footer: foot('A missed check-in just expires.', 'Nothing asks you to make it up.') });

  out['V4cWeeks.dc.html'] = board({ c: C.mood, grey: 'A thin week', white: 'still counts.', size: 124,
    body: `${panel(`${cap('Mood · weekly average', `${weeks.length} weeks from ${dm(weeks[0].from)}`)}
      <div style="margin-top: 40px; height: 720px; display: flex; align-items: flex-end; justify-content: space-between; border-bottom: 2px solid ${RULE};">
      ${weeks.map((w) => `<div style="width: 62px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 14px;">
        ${w === thin ? `<span style="padding: 8px 12px; border-radius: 12px; background: #141820; border: 2px solid #3a4152; font-size: 26px; font-weight: 600; color: ${TEXT}; white-space: nowrap;">${w.done} of ${w.scheduled}</span>` : ''}
        <span style="font-size: 26px; font-weight: 600; color: ${w === thin ? TEXT : DIM}; ${NUMS}">${f1(w.mood)}</span>
        <div style="width: 62px; height: ${Math.round(w.mood * 56)}px; border-radius: 14px 14px 4px 4px; background: ${C.mood}; opacity: ${w === thin ? 1 : 0.45};"></div>
      </div>`).join('')}
      </div>
      <div style="display: flex; justify-content: space-between; margin-top: 18px;">${weeks.map((w) => `<span style="width: 62px; text-align: center; font-size: 22px; color: ${w === thin ? TEXT : DIM}; ${NUMS}">${w.done}</span>`).join('')}</div>
      <p style="margin: 14px 0 0; font-size: 26px; color: ${DIM}; text-align: center;">check-ins answered each week</p>`)}
    ${says(`The week of ${dm(thin.from)} had ${thin.done} of ${thin.scheduled} check-ins answered. ${mo} that week: ${f1(thin.mood)}.`, 'The thinnest week')}`,
    footer: foot(`${WORDS[thin.done] ?? thin.done} answers is still a week of data.`, 'It uses what&rsquo;s there.') });

  out['V4dBlank.dc.html'] = board({ c: C.mood, grey: 'A blank day', white: 'is just a blank day.',
    body: `<div style="display: flex; flex-direction: column; gap: 20px;">${blankRows.map((d) => {
      const vals = d.rows.map((r) => r.mood);
      return d.n
        ? `<div style="background: #141820; border: 2px solid ${LINE}; border-radius: 36px; padding: 44px 52px; display: flex; align-items: center; gap: 32px;"><div style="flex: 1;"><p style="margin: 0; font-size: 42px; font-weight: 500; color: #c8d0e0;">${wdm(d.date)}</p><p style="margin: 10px 0 0; font-size: 32px; color: ${MUTE};">${d.n} check-in${d.n === 1 ? '' : 's'} · ${mo} ${Math.min(...vals) === Math.max(...vals) ? vals[0] : `${Math.min(...vals)} to ${Math.max(...vals)}`}</p></div><div style="display: flex; gap: 10px; align-items: flex-end; height: 90px;">${vals.map((v) => `<span style="width: 26px; height: ${v * 9}px; border-radius: 8px; background: ${C.mood};"></span>`).join('')}</div></div>`
        : `<div style="box-sizing: border-box; border: 3px dashed #2a3040; border-radius: 36px; padding: 44px 52px;"><p style="margin: 0; font-size: 42px; font-weight: 500; color: ${DIM};">${wdm(d.date)}</p><p style="margin: 10px 0 0; font-size: 32px; color: ${DIM};">No check-ins.</p></div>`;
    }).join('')}</div>`,
    footer: foot('No red marks. No &ldquo;you broke your streak&rdquo;.', 'History just says what happened.') });

  out['V4eQuilt.dc.html'] = board({ c: C.mood, grey: 'No streak', white: 'to protect.', size: 124,
    body: `${panel(`${cap('Mood · every day', SPAN)}<div style="margin-top: 44px;">${quilt({ value: (d) => (d.n ? d.s.mood : null), c: C.mood, width: 960 })}</div>${legend([[swatch(C.mood), 'Brighter is higher mood'], [hollow, 'No check-in']])}`)}
    ${says(`${TOTAL.logged} of ${TOTAL.days} days have a check-in. Nothing counts the other ${TOTAL.days - TOTAL.logged}.`, 'Three months')}`,
    footer: foot('There is no counter to reset.', 'Pick it up on any day you like.') });

  set('A4 · Miss · Mood', [['V4aMonth.dc.html', `A4a · ${WORDS[monthMissed] ?? monthMissed} missed, still a month`], ['V4bNumber.dc.html', `A4b · ${TOTAL.missed}`], ['V4cWeeks.dc.html', 'A4c · A thin week'], ['V4dBlank.dc.html', 'A4d · A blank day'], ['V4eQuilt.dc.html', 'A4e · No streak to protect']]);

  // == A5 · Track only what you choose · Dizziness (body) =====================
  const diz = hl('Dizziness', C.body);
  const BODY_LABELS = { fatigue: 'Fatigue across the day', pain_mechanical: 'Joint &amp; muscle pain', pain_widespread: 'Widespread pain', joint_instability: 'Joint instability', breathlessness: 'Breathing', orthostatic: 'Dizziness', gut: 'Gut', brain_fog: 'Brain fog', exhaustion: 'End of day exhaustion' };
  const active = t.profiles[0].body_domains_active.map((d) => need(BODY_LABELS[d], 'label for ' + d) && d);
  const dizzySentence = `Your ${diz} tends to be worse first thing than by evening, holding true on ${dizzy.held} of ${dizzy.total} days.`;
  const bigToggle = `<div style="width: 122px; height: 74px; border-radius: 37px; background: #475569; position: relative; flex-shrink: 0;"><div style="position: absolute; top: 5px; left: 53px; width: 64px; height: 64px; border-radius: 50%; background: #fff;"></div></div>`;

  out['V5aSwitch.dc.html'] = board({ c: C.body, grey: 'Body tracking is off', white: 'until you want it.',
    body: `${panel(`<div style="display: flex; align-items: center; justify-content: space-between; gap: 32px;"><div><p style="margin: 0; font-size: 48px; font-weight: 600; color: ${TEXT};">Body tracking</p><p style="margin: 10px 0 0; font-size: 32px; color: ${MUTE};">Fatigue, pain, and other physical symptoms</p></div>${bigToggle}</div>
      <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-top: 52px; padding-top: 48px; border-top: 2px solid ${LINE};">${active.map((d) => pill(BODY_LABELS[d], C.body, d === 'orthostatic')).join('')}</div>`)}
    ${says(dizzySentence, 'What switching it on found', `${dizzy.total} days with both a morning and an evening reading`)}`,
    footer: foot('Mind, body, or both.', 'Only what matters to you.') });

  const dumbbells = (() => {
    const list = days.slice(-30), w = 970, h = 900, x = (i) => 20 + (i * (w - 40)) / 29, y = (v) => h - 20 - ((v - 1) / 9) * (h - 40);
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Dizziness each morning and evening" style="display: block; margin-top: 40px; border-bottom: 2px solid ${RULE};">${[2, 4, 6, 8].map((v) => `<line x1="0" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="#171b24" stroke-width="2"></line><text x="0" y="${y(v) - 10}" font-size="22" fill="#4a5568" font-family="Inter, sans-serif">${v}</text>`).join('')}
      ${list.map((d, i) => { if (!d.b || !num(d.b.orthostatic)) return ''; const e = d.b.orthostatic, m = d.b.morning_orthostatic;
        return (num(m) ? `<line x1="${x(i)}" x2="${x(i)}" y1="${y(m)}" y2="${y(e)}" stroke="${C.body}" stroke-width="5" opacity="0.5"></line><circle cx="${x(i)}" cy="${y(m)}" r="12" fill="${C.body}"></circle>` : '') + `<circle cx="${x(i)}" cy="${y(e)}" r="10" fill="${GROUND}" stroke="${C.body}" stroke-width="4"></circle>`; }).join('')}</svg>
      <div style="display: flex; justify-content: space-between; margin-top: 20px;"><span style="font-size: 28px; color: ${DIM};">${dm(list[0].date)}</span><span style="font-size: 28px; color: ${DIM};">${dm(list[29].date)}</span></div>
      ${legend([[`<span style="width: 28px; height: 28px; border-radius: 14px; background: ${C.body};"></span>`, 'On waking'], [`<span style="width: 28px; height: 28px; box-sizing: border-box; border-radius: 14px; border: 4px solid ${C.body};"></span>`, 'By evening']])}`;
  })();
  out['V5bMornings.dc.html'] = board({ c: C.body, grey: 'Worse first thing?', white: 'Now you can show it.',
    body: `${panel(`${cap('Dizziness · morning and evening', 'last 30 days')}${dumbbells}`)}
    ${says(dizzySentence, 'In the report')}`,
    footer: foot('The morning check-in is optional.', 'Without it, this stays a hunch.') });

  out['V5cNumber.dc.html'] = poster({ c: C.body, big: `${dizzy.held} of ${dizzy.total}`, bigSize: 280,
    line: `mornings, ${hl('dizziness', C.body)} was worse than by evening.`,
    sub: `${f1(dizzy.am)} on waking, ${f1(dizzy.pm)} by evening, on average.`,
    body: panel(`${cap('Each morning with both readings', `${dizzy.total} days`)}
      <div style="display: flex; flex-wrap: wrap; gap: 14px; margin-top: 40px;">${both.map((d) => d.b.morning_orthostatic > d.b.orthostatic ? `<span style="width: 68px; height: 68px; border-radius: 16px; background: ${C.body};"></span>` : `<span style="width: 68px; height: 68px; box-sizing: border-box; border-radius: 16px; border: 3px dashed #3a4152;"></span>`).join('')}</div>
      ${legend([[swatch(C.body), 'Worse on waking'], [hollow, 'Not that day']])}`),
    footer: foot('&ldquo;I think mornings are worse&rdquo;', `becomes ${dizzy.held} of ${dizzy.total}.`) });

  out['V5dThree.dc.html'] = board({ c: C.body, grey: 'Three sliders', white: 'before the day starts.',
    body: `<div style="box-sizing: border-box; background: #10141C; border: 2px solid #2D3748; border-radius: 52px; padding: 68px 64px 64px;">
      <p style="font-size: 32px; color: ${C.body}; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 60px;">Morning body check-in</p>
      <div style="display: flex; flex-direction: column; gap: 72px;">
      ${bigSlider({ label: 'Dizziness', value: lastBody.b.morning_orthostatic, c: C.body, low: 'Fine', high: 'Rough' })}
      ${bigSlider({ label: 'Fatigue across the day', value: lastBody.b.morning_fatigue, c: C.body, low: 'Light', high: 'Heavy all day' })}
      ${bigSlider({ label: 'Joint &amp; muscle pain', value: lastBody.b.morning_pain_mechanical, c: C.body, low: 'None', high: 'Severe' })}
      </div>
    </div>
    ${doneButton}`,
    footer: foot('The morning check-in is optional.', 'You choose which symptoms it asks about.', `Sample data · ${wdm(lastBody.date)}`) });

  out['V5eWords.dc.html'] = board({ c: C.body, grey: 'No diagnosis needed.', white: 'Just what you notice.',
    body: `${panel(`${cap('Pick from plain words')}
      <div style="display: flex; flex-wrap: wrap; gap: 18px; margin-top: 44px;">${active.map((d) => `<span style="font-size: 44px; font-weight: 500; padding: 24px 40px; border-radius: 26px; background: ${d === 'orthostatic' ? tint(C.body, 0.22) : '#171b25'}; border: 2px solid ${d === 'orthostatic' ? C.body : '#2a3040'}; color: ${d === 'orthostatic' ? TEXT : '#9aa3b5'};">${BODY_LABELS[d]}</span>`).join('')}</div>`)}
    ${says(dizzySentence, 'What it says back')}
    <p style="margin: 8px 0 0; font-size: 38px; line-height: 1.45; color: ${MUTE}; text-align: center;">Symetric doesn&rsquo;t diagnose, and you don&rsquo;t<br>need a diagnosis to start.</p>`,
    footer: foot('Symptoms, in the words you&rsquo;d use.', 'No condition names anywhere.') });

  set('A5 · Choose · Dizziness (body)', [['V5aSwitch.dc.html', 'A5a · Off until you want it'], ['V5bMornings.dc.html', 'A5b · Worse first thing?'], ['V5cNumber.dc.html', `A5c · ${dizzy.held} of ${dizzy.total}`], ['V5dThree.dc.html', 'A5d · Three sliders'], ['V5eWords.dc.html', 'A5e · No diagnosis needed']]);

  // == A6 · Did that change actually help? · Joint instability (body) =========
  const ji = hl('Joint instability', C.body);
  const around = days.filter((d) => d.date >= joint.from && d.date <= joint.to);
  const markerLabel = `${physio.label} · ${dm(physio.marker_date)}`;
  const jointPanel = (h) => panel(`${cap('Joint instability · evening check-in', `${dm(joint.from)} to ${dm(joint.to)}`)}
      <div style="margin-top: 110px;">${dailyBars({ list: around, value: (d) => (d.b && num(d.b.joint_instability) ? d.b.joint_instability : null), lit: (d) => d.date > physio.marker_date, c: C.body, h, marker: { i: around.findIndex((d) => d.date === physio.marker_date), label: markerLabel } })}</div>`);

  out['V6aBeforeAfter.dc.html'] = board({ c: C.body, grey: 'Did physio help,', white: 'or did it just feel like it?', size: 96,
    body: `${panel(`${cap('Joint instability · average', `${joint.w} days either side`)}
      ${bars({ items: [{ k: 'Before', v: joint.before, on: false, sub: `${joint.befDays} days logged` }, { k: 'After', v: joint.after, on: true, sub: `${joint.aftDays} days logged`, tag: signed(joint.change) }], c: C.body, h: 980, w: 260 })}`)}
    ${says(jointSentence, 'Events', jointEvidence)}`,
    footer: foot('&ldquo;A bit better, I think&rdquo;', 'isn&rsquo;t much to go on. This is.') });

  out['V6bMarker.dc.html'] = board({ c: C.body, grey: 'Mark the day', white: 'something changed.', size: 116,
    body: `${jointPanel(900)}
    ${says(jointSentence, 'Events', jointEvidence)}`,
    footer: foot('One tap on the day it starts.', 'The before and after sort themselves out.') });

  out['V6cNumber.dc.html'] = poster({ c: C.body, big: signed(joint.change), bigSize: 500,
    line: `points of ${hl('joint instability', C.body)} since physio started.`,
    sub: `${f1(joint.before)} in the ${joint.w} days before, ${f1(joint.after)} ${jointOpen ? 'since' : `in the ${joint.w} days after`}.`,
    body: jointPanel(420),
    footer: foot('Not a feeling about whether it&rsquo;s working.', 'A number, with the days behind it.') });

  out['V6dCaveat.dc.html'] = board({ c: C.body, grey: 'It shows the change.', white: 'It doesn&rsquo;t claim the cause.', size: 96,
    body: `<div style="box-sizing: border-box; background: #141820; border: 2px solid ${LINE}; border-radius: 40px; padding: 60px 64px;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 28px;"><span style="font-size: 32px; font-weight: 600; color: ${SOFT};">${physio.label}</span><span style="font-size: 28px; color: ${DIM}; white-space: nowrap;">${dm(physio.marker_date)}</span></div>
      <p style="margin: 0; font-size: 54px; line-height: 1.32; color: ${TEXT};">${jointSentence}</p>
      <p style="margin: 24px 0 0; font-size: 30px; color: ${DIM};">${jointEvidence}</p>
    </div>
    <div style="box-sizing: border-box; border: 2px dashed #2f3646; border-radius: 40px; padding: 56px 64px;">
      <p style="margin: 0; font-size: 44px; line-height: 1.42; color: #b0b8c8;">These are observations from your data, not clinical conclusions. Patterns in the period after a marker don&rsquo;t imply causation.</p>
      <p style="margin: 28px 0 0; font-size: 28px; color: ${DIM};">Printed under every result on the Events screen</p>
    </div>`,
    footer: foot('What changed, and when.', 'What to make of it is for you and your clinician.') });

  const MARK_ICON = {
    medication: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"></path><path d="m8.5 8.5 7 7"></path>',
    therapy: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>',
    life_event: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 7 9 6 9-6"></path>',
  };
  const MARK_KIND = { medication: 'Medication', therapy: 'Therapy', life_event: 'Life event' };
  out['V6eMarkers.dc.html'] = board({ c: C.body, grey: 'Meds. Physio.', white: 'A letter in the post.', size: 112,
    body: `<div style="display: flex; flex-direction: column; gap: 24px;">${eventMarkers.map((m) => { const on = m === physio; return `<div style="box-sizing: border-box; background: #141820; border: 2px solid ${on ? '#3a4152' : LINE}; border-radius: 40px; padding: 48px 52px; display: flex; align-items: center; gap: 40px;">
      <div style="width: 112px; height: 112px; border-radius: 30px; background: #1b2030; display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="${SOFT}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MARK_ICON[m.marker_type]}</svg></div>
      <div style="flex: 1;"><p style="margin: 0; font-size: 26px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: ${MUTE};">${MARK_KIND[m.marker_type]} · ${dm(m.marker_date)}</p><p style="margin: 12px 0 0; font-size: 44px; line-height: 1.25; font-weight: 500; color: ${TEXT};">${m.label}</p></div>
    </div>`; }).join('')}</div>
    ${says(jointSentence, 'What followed the last one', jointEvidence)}`,
    footer: foot('Anything that might have moved things.', 'Mark it once, see what followed.') });

  set('A6 · Change · Joint instability (body)', [['V6aBeforeAfter.dc.html', 'A6a · Before and after'], ['V6bMarker.dc.html', 'A6b · Mark the day'], ['V6cNumber.dc.html', `A6c · ${signed(joint.change)}`], ['V6dCaveat.dc.html', 'A6d · Change, not cause'], ['V6eMarkers.dc.html', 'A6e · Meds, physio, a letter']]);

  // == A7 · One-off payment · Sensory overwhelm ==================================
  const so = hl('Sensory overwhelm', C.sens);
  out['V7aYear.dc.html'] = board({ c: C.sens, grey: 'Paid once.', white: 'Still yours next year.', size: 116,
    body: `${panel(`${cap('What it costs, month by month')}
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 44px;">${Array.from({ length: 12 }, (_, i) => `<div style="height: 230px; box-sizing: border-box; border-radius: 32px; ${i === 0 ? `background: ${FILL};` : `border: 2px solid ${LINE}; background: #141820;`} padding: 30px 34px; display: flex; flex-direction: column; justify-content: space-between;"><span style="font-size: 26px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: ${i === 0 ? ON_FILL : DIM};">Month ${i + 1}</span><span style="font-family: ${DISPLAY}; font-weight: 700; font-size: ${i === 0 ? 62 : 56}px; letter-spacing: -0.03em; color: ${i === 0 ? '#fff' : '#4a5568'}; ${NUMS}">${i === 0 ? 'Paid' : 'AU$0'}</span></div>`).join('')}</div>`)}
    <div style="display: flex; flex-direction: column; gap: 20px;">${row('Subscription', 'None')}${row('In-app purchases', 'None')}</div>`,
    footer: foot('No renewal date to remember.', 'Nothing to cancel.', '') });

  out['V7bGuarantee.dc.html'] = board({ c: C.sens, grey: '28 days to decide.', white: 'No use to you? Full refund.', size: 96,
    body: `${panel(`${cap('Sensory overwhelm · 28 days', `${dm(four[0].date)} to ${dm(four[27].date)}`)}
      ${monthGrid({ list: four, value: (d) => (d.n ? d.s.sensory_sensitivity : null), lit: (d) => d.wd === sens.peak, c: C.sens, cellH: 190 })}
      ${legend([[swatch(C.sens), sens.name], [hollow, 'No check-in']])}`, '56px 34px 48px')}
    ${says(`${so} runs ${f1(sens.gap)} points higher on ${sens.name}, holding true in ${sens.held} of ${sens.total} weeks.`, 'What four weeks can show')}`,
    footer: foot('The guarantee runs four weeks.', 'This is four weeks of check-ins.') });

  out['V7cNumber.dc.html'] = dcPage(`<div style="${ROOT}">
  <div style="padding: 170px 110px 0;">
    ${bar(C.sens)}
    <p style="margin: 60px 0 0; font-family: ${DISPLAY}; font-weight: 700; font-size: 110px; line-height: 1; letter-spacing: -0.04em; color: ${MUTE};">You pay</p>
    <p style="margin: 0 0 0 -14px; font-family: ${DISPLAY}; font-weight: 700; font-size: 380px; line-height: 0.95; letter-spacing: -0.07em; color: ${TEXT}; white-space: nowrap;">once.</p>
    <p style="margin: 36px 0 0; font-family: ${DISPLAY}; font-weight: 700; font-size: 120px; line-height: 1.04; letter-spacing: -0.04em; color: ${TEXT};">Every feature,<br>from day one.</p>
    <p style="margin: 44px 0 0; font-size: 44px; line-height: 1.45; color: ${MUTE}; max-width: 980px;">No subscription. No ads.<br>No in-app purchases. Nothing locked.</p>
  </div>
  <div style="position: absolute; left: 96px; right: 96px; top: 1640px; display: flex; flex-direction: column; gap: 20px;">
    ${row('Guarantee', '28 days, full refund', true)}${row('Your data', 'Never sold')}${row('AI', 'Doesn&rsquo;t read your entries')}
  </div>
  <div style="position: absolute; left: 0; right: 0; bottom: 130px; display: flex; align-items: center; justify-content: center; gap: 18px;">${logo('mk-v7c', 64, SLATE_TILE)}<span style="font-weight: 600; font-size: 44px; letter-spacing: -0.02em; color: ${TEXT};">symetric</span></div>
</div>`);

  out['V7dQuiet.dc.html'] = board({ c: C.sens, grey: 'No ads.', white: 'Nothing flashing at you.', size: 108,
    body: `<p style="margin: -24px 0 16px; font-size: 40px; line-height: 1.4; color: ${MUTE}; text-align: center;">A quiet app, for the days when<br>${hl('sensory overwhelm', C.sens)} is already high.</p>
    <div style="display: flex; flex-direction: column; gap: 20px;">${row('Ads', 'None', true)}${row('Streaks and badges', 'None')}${row('Subscription', 'None')}${row('In-app purchases', 'None')}${row('Price', 'One-off payment')}${row('Guarantee', '28 days, full refund')}</div>`,
    footer: foot('You pay once, so nothing in it', 'is trying to sell you anything.', '') });

  out['V7ePrivate.dc.html'] = board({ c: C.sens, grey: 'No AI reads', white: 'your entries.', size: 124, fonts: CAVEAT, gap: 56,
    body: `${note(contextNote.notes, `${wdm(contextNote.scheduled_date)} · a context note`, -2, 940)}
    <div style="display: flex; flex-direction: column; gap: 20px; margin-top: 16px;">${row('Who reads this', 'You', true)}${row('AI', 'Doesn&rsquo;t read your entries')}${row('Your data', 'Never sold')}${row('Your records', 'Export or delete any time')}${row('Price', 'One-off payment')}</div>`,
    footer: foot('You&rsquo;re the customer, not the product.', 'That is what the one payment is for.', 'Sample data · the note is from the sample set') });

  set('A7 · Price · Sensory overwhelm', [['V7aYear.dc.html', 'A7a · Paid once'], ['V7bGuarantee.dc.html', 'A7b · 28 days to decide'], ['V7cNumber.dc.html', 'A7c · Once'], ['V7dQuiet.dc.html', 'A7d · Nothing flashing'], ['V7ePrivate.dc.html', 'A7e · No AI reads it']]);

  return { boards: out, rows };
}
