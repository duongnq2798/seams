// s05: SEAMA-1 -> Seams panel -> Ask on the Legal seam (the bot is the suggested person) -> Send. Real speed.
// node sv-s05.mjs dry  -> stops at the Send button and presses Cancel (posts nothing)
// node sv-s05.mjs take -> sends the ask to the test bot
import { ENV, open, SITE } from './svlib.mjs';

const MODE = process.argv[2] || 'dry';
const s = await open();
const { page } = s;
await s.size();
await page.goto(`${SITE}/browse/SEAMA-1`);
await s.size();
await page.waitForTimeout(9000);
let f = s.appFrame(new RegExp(ENV));
if (!f) {
  await page.mouse.click(412, 174);
  await s.sleep(1500);
  await page.getByText('Seams', { exact: true }).last().click();
  await s.sleep(9000);
  f = s.appFrame(new RegExp(ENV));
}
await f.getByText('Owned by AWS Support.').waitFor({ timeout: 40000 });
// Bring the Seams panel near the top of the work item column.
const heading = page
  .getByText('Seams', { exact: true })
  .filter({ hasNot: page.locator('a') })
  .first();
for (let k = 0; k < 8; k++) {
  const bb = await f.frameElement().then((e) => e.boundingBox());
  const d = Math.round(bb.y - 300);
  if (Math.abs(d) < 30) break;
  await page.mouse.move(800, 600);
  await page.mouse.wheel(0, d);
  await s.sleep(700);
}
await s.sleep(1500);
s.cur = { x: 1100, y: 640 };
await s.pointer();
const name = MODE === 'take' ? 's05-ask' : 's05-dry';
await s.record(name);
const row = f.getByText(/Ask config-fy26-bot/).first();
await s.until(0.8);
await s.hoverOn(f.getByText('Owned by AWS Support.'), 1.4, 0.4);
s.mark('owned');
await s.until(3.0);
await s.hoverOn(row, 1.3, 0.45);
s.mark('row');
const ask = f.getByRole('button', { name: 'Ask' }).nth(1);
await s.until(5.4);
await s.hoverOn(ask, 1.2);
s.mark('on ask');
await s.until(6.4);
await s.click();
s.mark('click ask');
await f.getByText(/^Ask Legal$/).waitFor();
await s.until(8.0);
await s.moveTo(820, 700, 1.3);
await s.wheel(4);
s.mark('scrolled');
const sel = f.locator('select').first();
await s.until(10.4);
await s.hoverOn(sel, 1.3, 0.12);
s.mark('to');
await s.until(12.6);
await s.hoverOn(f.getByText(/^Assigned to SEAMA-15$/), 1.2, 0.3);
s.mark('reason');
const pv = f.getByText(/an epic AWS Support is waiting on/).first();
await s.until(14.8);
await s.hoverOn(pv, 1.5, 0.3);
s.mark('preview');
await s.until(16.8);
await s.hoverOn(pv, 1.6, 0.75);
s.mark('preview b');
const send = f.getByRole('button', { name: 'Send' });
await s.until(19.0);
await s.hoverOn(send, 1.2);
s.mark('on send');
await s.shot(name + '-send');
if (MODE !== 'take') {
  await s.until(20.0);
  await s.clickOn(f.getByRole('button', { name: 'Cancel' }), 1.1);
  s.mark('cancel (dry)');
  await s.until(22.0);
  await s.stop(name);
  await s.done();
  process.exit(0);
}
await s.until(20.0);
await s.click();
s.mark('click send');
const asked = f.getByText(/^Asked /).first();
await asked.waitFor({ timeout: 30000 });
s.mark('asked shown');
await s.sleep(800);
await s.hoverOn(asked, 1.3, 0.4);
s.mark('on asked');
await s.sleep(3500);
await s.stop(name);
await s.shot(name + '-end');
console.log((await f.locator('body').innerText()).slice(0, 900));
await s.done();
