// s07: admin page, Check asks now, then the Privacy line. Real speed.
import { APP, ENV, open, SITE } from './svlib.mjs';

const s = await open();
const { page } = s;
await s.size();
await page.goto(`${SITE}/jira/settings/apps/${APP}/${ENV}`);
await s.size();
await page.waitForTimeout(10000);
const f = s.appFrame(new RegExp(ENV));
await f.getByRole('button', { name: 'Check asks now' }).waitFor({ timeout: 40000 });
await s.sleep(2000);
console.log((await f.locator('body').innerText()).slice(0, 1500));
s.cur = { x: 1200, y: 600 };
await s.pointer();
await s.record('s07-admin');
const btn = f.getByRole('button', { name: 'Check asks now' });
await s.until(0.8);
await s.hoverOn(btn, 1.4);
s.mark('on check');
await s.until(2.2);
await s.click();
s.mark('click check');
const line = f.getByText(/^Last check /).first();
await f
  .getByText(/^Last check 0m ago/)
  .first()
  .waitFor({ timeout: 60000 })
  .catch(() => {});
s.mark('checked');
await s.sleep(600);
await s.hoverOn(line, 1.3, 0.5);
s.mark('on line');
const priv = f.getByText(/^Personal data last reported/).first();
await s.sleep(2200);
await s.hoverOn(priv, 1.5, 0.3);
s.mark('privacy a');
await s.sleep(2200);
await s.hoverOn(priv, 1.5, 0.75);
s.mark('privacy b');
await s.sleep(2500);
await s.stop('s07-admin');
await s.shot('s07-end');
await s.done();
