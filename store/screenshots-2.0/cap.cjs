// Drives the local web demo and saves phone screenshots at 3x (1170 x 2532).
//   NODE_PATH=<native>/scripts/data-film/node_modules node cap.cjs <out-dir> <step>...
// VIEW=800x1280x2 sets another screen size (width x height x pixel ratio); PORT picks the server.
// Steps: <text> tap | seek:<text> (scroll to it) | shot:<name> | list | wait:<ms> | scroll:<px> | goto:<path> | text (print visible text)
// Before every shot the demo-only "Tour" button and any tour card are removed.
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BUTTONS = '[role="button"], button, [tabindex="0"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"]';
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

async function closeTour(page) {
  // The tour card has a close button whose text is the multiplication sign.
  for (let i = 0; i < 3; i++) {
    const closed = await page.evaluate(selector => {
      const el = [...document.querySelectorAll(selector)].find(e => (e.textContent || '').trim() === '✕');
      if (!el) return false;
      el.click();
      return true;
    }, BUTTONS);
    if (!closed) break;
    await sleep(500);
  }
  await page.evaluate(selector => {
    for (const e of document.querySelectorAll(selector)) {
      if ((e.textContent || '').trim() === 'Tour') e.style.display = 'none';
    }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    for (const e of []) {
    }
  }, BUTTONS);
}

(async () => {
  const [out, ...steps] = process.argv.slice(2);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const page = await browser.newPage();
  const [vw, vh, vs] = (process.env.VIEW || '390x844x3').split('x').map(Number);
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: vs });
  await page.goto('http://localhost:' + (process.env.PORT || 8100) + '/', { waitUntil: 'networkidle0' });
  await sleep(2500);
  await closeTour(page);

  for (const step of steps) {
    if (step.startsWith('shot:')) {
      await closeTour(page);
      await sleep(300);
      await page.screenshot({ path: `${out}/${step.slice(5)}.png` });
    } else if (step.startsWith('wait:')) {
      await sleep(Number(step.slice(5)));
    } else if (step.startsWith('goto:')) {
      await page.goto('http://localhost:' + (process.env.PORT || 8100) + step.slice(5), { waitUntil: 'networkidle0' });
      await sleep(2500);
      await closeTour(page);
    } else if (step.startsWith('scroll:')) {
      await page.evaluate(px => {
        const scrollers = [...document.querySelectorAll('*')]
          .filter(e => e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible');
        const el = scrollers[scrollers.length - 1];
        if (el) el.scrollTop = px;
      }, Number(step.slice(7)));
      await sleep(500);
    } else if (step.startsWith('seek:')) {
      // Scroll so the element whose text starts with this sits near the top.
      const ok = await page.evaluate(t => {
        const els = [...document.querySelectorAll('div, span, p, h1, h2, h3')].filter(e => (e.textContent || '').trim().startsWith(t));
        const el = els[els.length - 1];
        if (!el) return false;
        el.scrollIntoView({ block: 'start' });
        const scrollers = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible');
        const sc = scrollers[scrollers.length - 1];
        if (sc) sc.scrollTop = Math.max(0, sc.scrollTop - 28);
        return true;
      }, step.slice(5));
      if (!ok) console.log(step + ': NOT FOUND');
      await sleep(500);
    } else if (step === 'list') {
      await closeTour(page);
      const labels = await page.evaluate(selector => [...document.querySelectorAll(selector)]
        .map(e => (e.textContent || '').trim().slice(0, 50)).filter(Boolean), BUTTONS);
      console.log('BUTTONS: ' + labels.join(' | '));
    } else if (step === 'text') {
      const t = await page.evaluate(() => document.body.innerText);
      console.log('TEXT: ' + t.replace(/\n+/g, ' / ').slice(0, 2500));
    } else {
      await closeTour(page);
      console.log(`${step}: ${(await tap(page, step)) ? 'tapped' : 'NOT FOUND'}`);
    }
  }
  await browser.close();
})();
