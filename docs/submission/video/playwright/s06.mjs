// s06: Rovo with the Seams agent. Recorded at real speed; sped up in the edit and marked.
import { writeFileSync } from 'node:fs';
import { APP, ENV, open, SITE, SV } from './svlib.mjs';

const s = await open();
const { page } = s;
await s.size();
await page.goto(`${SITE}/jira/apps/${APP}/${ENV}`);
await s.size();
await page.waitForTimeout(9000);
const panel = page.getByRole('region', { name: 'Panel' });
if (!(await panel.isVisible().catch(() => false))) {
  await page
    .getByRole('button', { name: /Ask Rovo/ })
    .first()
    .click();
}
await panel.getByRole('heading').first().waitFor({ timeout: 30000 });
await s.sleep(3000);
s.cur = { x: 1500, y: 560 };
await s.pointer();
await s.record('s06-rovo');
await s.sleep(1000);
async function settle(minMs = 6000) {
  const t0 = Date.now();
  let last = '',
    same = Date.now();
  for (;;) {
    const txt = await panel.innerText().catch(() => '');
    const busy = await panel
      .getByRole('button', { name: /^Stop/ })
      .count()
      .catch(() => 0);
    if (txt !== last) {
      last = txt;
      same = Date.now();
    }
    if (!busy && Date.now() - same > 4000 && Date.now() - t0 > minMs) return;
    if (Date.now() - t0 > 180000) return;
    await s.sleep(400);
  }
}
await s.clickOn(panel.getByRole('button', { name: /^Change agent/ }), 1.3);
s.mark('agent menu');
await s.sleep(900);
const search = page.getByPlaceholder('Search agents');
await s.clickOn(search, 1.1, 0.4);
await s.sleep(300);
await page.keyboard.type('Seams', { delay: 110 });
s.mark('typed agent');
await s.sleep(1800);
const opt = page
  .getByRole('menuitem', { name: /Seams/ })
  .or(page.getByRole('option', { name: /Seams/ }))
  .or(page.getByRole('button', { name: /^Seams/ }))
  .first();
await s.clickOn(opt, 1.1, 0.3);
s.mark('picked seams');
await s.sleep(3500);
const box = panel.getByRole('textbox').first();
await s.clickOn(box, 1.3, 0.3);
await s.sleep(500);
await page.keyboard.type('What is my team waiting on from other teams?', { delay: 55 });
s.mark('typed q1');
await s.sleep(900);
await page.keyboard.press('Enter');
s.mark('sent q1');
await settle();
s.mark('answer 1 done');
await s.sleep(2500);
await s.clickOn(box, 1.3, 0.3);
await s.sleep(500);
await page.keyboard.type('AWS Support', { delay: 70 });
s.mark('typed team');
await s.sleep(900);
await page.keyboard.press('Enter');
s.mark('sent team');
await settle();
s.mark('answer 2 done');
await s.moveTo(1650, 560, 1.4);
for (const n of [2, 2, 2, 2, 2, 2]) {
  await s.sleep(1700);
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, 100);
    await s.sleep(150);
  }
  s.mark('scroll');
}
await s.sleep(2500);
await s.stop('s06-rovo');
writeFileSync(SV + 'logs/s06-panel.txt', await panel.innerText());
await s.shot('s06-end');
await s.done();
