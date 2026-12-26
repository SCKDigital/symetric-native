// Derives the store-only record from the repo's sample generator, into this folder; the repo's sample is not changed.
const fs = require('fs');
const SR = require('path').join(__dirname, '../../../scripts/sample-report').split(require('path').sep).join('/') + '/';
let d = fs.readFileSync(SR + 'aisha-data.ts', 'utf8');
let g = fs.readFileSync(SR + 'generate-aisha.ts', 'utf8');
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 70)); return s.split(a).join(b); };

// A whole week with nothing logged.
d = rep(d, 'new Set([6, 7, 15, 19, 26, 30, 48, 54, 56, 62, 68, 75, 76, 83])', 'new Set([6, 7, 15, 19, 26, 30, 48, 54, 56, 57, 58, 59, 60, 61, 62, 68, 75, 76, 83])');
d = rep(d, "if (rand() < 0.07) continue; // the odd unlogged night", "if (rand() < 0.07) continue; // the odd unlogged night\n    if (LOW_WEEK.includes(i)) continue;");
d = rep(d, "if (!BODY_NOTES[i] && (LOW_WEEK.includes(i) ? rand() < 0.5 : rand() < 0.12)) continue;", "if (LOW_WEEK.includes(i)) continue;\n    if (!BODY_NOTES[i] && rand() < 0.12) continue;");
// Body measures most people recognise; brain fog is the one logged morning and evening that runs higher first thing.
d = rep(d, "const BODY = ['fatigue', 'pain_mechanical', 'pain_widespread', 'joint_instability', 'breathlessness', 'orthostatic', 'brain_fog', 'exhaustion'] as const;", "const BODY = ['fatigue', 'pain_mechanical', 'pain_widespread', 'brain_fog', 'exhaustion'] as const;");
d = rep(d, "const MORNING = ['fatigue', 'pain_mechanical', 'orthostatic'] as const;", "const MORNING = ['fatigue', 'pain_mechanical', 'brain_fog'] as const;");
d = rep(d, "if (d !== 'gut') row[d] = v;", "if ((BODY as readonly string[]).includes(d)) row[d] = v;");
d = rep(d, "row.morning_orthostatic = clamp(Math.round(6.3 + noise(1.2)), 0, 10);", "row.morning_brain_fog = clamp(Math.round((row.brain_fog as number) + (rand() < 0.07 ? -0.6 : 3.1) + noise(0.8)), 0, 10);");
// Everyday events and notes, no medicine or condition names, no cycle tracking.
d = rep(d, "marker(MED_DAY, 'medication', 'Increased sertraline to 150mg', 'increase'),", "marker(MED_DAY, 'therapy', 'Started weekly counselling'),");
d = rep(d, "'ADHD assessment referral letter arrived'", "'Moved house'");
d = rep(d, "'Started hypermobility physiotherapy'", "'Started physiotherapy'");
d = rep(d, "...CYCLE_DAY_ONES.map(i => marker(i, 'cycle_phase', 'Day 1', 'day_one')),", "");
d = rep(d, "cycle_tracking_enabled: true", "cycle_tracking_enabled: false");
d = rep(d, "'Assessment letter came. Good news, apparently. Could not settle all afternoon.'", "'Moving day. Could not settle all afternoon.'");
d = rep(d, "8: 'Knee gave way going down stairs',", "8: 'Overdid it in the garden, sore all over',");
d = rep(d, "'Stood up too fast after a shower, went grey and had to sit back down'", "'Hit a wall after lunch and had to lie down'");
d = rep(d, "'Pushed through the flare week and paid for it the next two days'", "'Pushed through the move and paid for it the next two days'");
d = rep(d, "66: 'Wrist went reaching for a high shelf',", "66: 'Sore after a long drive',");
d = d.replace(/const eventSpec: \[number, string, \[string, string\] \| null\]\[\] = \[[\s\S]*?\n  \];/, "const eventSpec: [number, string, [string, string] | null][] = [\n    ];");
if (d.includes('subluxation')) throw new Error('events not replaced');
d = rep(d, "focus_areas: ['Fatigue', 'Dizziness on standing', 'The Wednesday pattern']", "focus_areas: ['Brain fog in the mornings', 'Fatigue', 'Sleep']");
d = rep(d, "'Could the anxiety and pain flare in the weeks after the assessment letter be linked to it?'", "'Could the anxiety and pain flare in the weeks after the move be linked to it?'");
d = rep(d, "'Is the morning dizziness worth raising before the cardiology referral comes through?'", "'Why is the brain fog so much worse first thing in the morning?'");
fs.writeFileSync(__dirname + '/store-data.ts', d);

g = rep(g, "from './fake-supabase'", `from '${SR}fake-supabase'`);
g = rep(g, "from './aisha-data'", "from './store-data'");
g = rep(g, "Started the week the ADHD assessment letter came, couldn't focus at all and the aching all over came back.", "Started the week we moved, couldn't focus at all and the aching all over came back.");
fs.writeFileSync(__dirname + '/gen-store.ts', g);
console.log('wrote store-data.ts, gen-store.ts');
