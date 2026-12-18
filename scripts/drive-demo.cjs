// Clicks through the web demo in headless Chrome and takes screenshots: the
// way to look at a screen without a phone.
//
//   npm run build:demo
//   npx serve@14.2.4 dist/demo -l 8100          (in another terminal)
//   NODE_PATH=scripts/data-film/node_modules node scripts/drive-demo.cjs <out-dir> <step>...
//
// Steps run in order:
//   <text>        tap the first button whose text is, or starts with, <text>
//   shot:<name>   save <out-dir>/<name>.png
//   list          print every button's text (to find the next step)
//   wait:<ms>     pause
//   scroll:<px>   scroll the innermost scrolling view to <px>
//
// Example, the body check-in:
//   node scripts/drive-demo.cjs out "✕" "Snooze 5 min" "Log body check-in" wait:1500 shot:body list
//
// "✕" closes the demo tour's first card. The page is a 390x844 phone at 2x.
// It opens http://localhost:8100/ (the bare app, not the /demo frame).
//
// puppeteer-core comes from scripts/data-film's install (it records the
// marketing films), hence NODE_PATH. It drives the Chrome already on the
// machine; set CHROME if it is not at the Windows default path.

const puppeteer = require('puppeteer-core');

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BUTTONS = '[role="button"], button, [tabindex="0"], [role="tab"], [role="checkbox"], [role="radio"]';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function tap(page, text) {
  const found = await page.evaluate((t, selector) => {
    const els = [...document.querySelectorAll(selector)];
    const el = els.find(e => (e.textContent || '').trim() === t) || els.find(e => (e.textContent || '').trim().startsWith(t));
    if (!el) return false;
    el.click();
    return true;
  }, text, BUTTONS);
  await sleep(700);
  return found;
}

(async () => {
  const [out, ...steps] = process.argv.slice(2);
  if (!out) throw new Error('usage: node scripts/drive-demo.cjs <out-dir> <step>...');

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto('http://localhost:8100/', { waitUntil: 'networkidle0' });
  await sleep(2500);

  for (const step of steps) {
    if (step.startsWith('shot:')) {
      await page.screenshot({ path: `${out}/${step.slice(5)}.png` });
    } else if (step.startsWith('wait:')) {
      await sleep(Number(step.slice(5)));
    } else if (step.startsWith('scroll:')) {
      await page.evaluate(px => {
        const scrollers = [...document.querySelectorAll('*')]
          .filter(e => e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible');
        const el = scrollers[scrollers.length - 1];
        if (el) el.scrollTop = px;
      }, Number(step.slice(7)));
      await sleep(400);
    } else if (step === 'list') {
      const labels = await page.evaluate(selector => [...document.querySelectorAll(selector)]
        .map(e => (e.textContent || '').trim().slice(0, 40)).filter(Boolean), BUTTONS);
      console.log(labels.join(' | '));
    } else {
      console.log(`${step}: ${(await tap(page, step)) ? 'tapped' : 'NOT FOUND'}`);
    }
  }
  await browser.close();
})();
