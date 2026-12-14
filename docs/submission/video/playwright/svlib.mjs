// Shared helpers for the Seams demo takes: Playwright over CDP, a drawn Windows pointer, the DevTools screencast of the page.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
// Working files (takes, logs, stills) live beside this folder and are not committed; see ../README.md.
export const SV = fileURLToPath(new URL('../', import.meta.url)).replace(/\\/g, '/');
// The Jira site's host name is read from site.txt (git-ignored), never committed.
export const SITE = 'https://' + readFileSync(SV + 'site.txt', 'utf8').trim();
export const APP = 'e5166bc4-8bd1-45c8-9ab9-5618ae8f761b';
export const ENV = 'e4c6b9db-5ed1-4732-9782-0ebc2e27d099';
const ptr = 'data:image/png;base64,' + readFileSync(SV + 'pointer.png').toString('base64');

export async function open() {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
  const page = b.contexts()[0].pages()[0];
  const s = { b, page, cur: { x: 960, y: 500 }, log: [], T0: Date.now(), ff: null };
  s.sleep = (ms) => page.waitForTimeout(ms);
  s.mark = (w) => {
    const t = (Date.now() - s.T0) / 1000;
    s.log.push([t, w]);
    console.log(t.toFixed(2), w);
  };
  s.appFrame = (re) => page.frames().find((f) => f !== page.mainFrame() && re.test(f.url()));
  s.pointer = async () => {
    await page.evaluate(
      ({ src, x, y }) => {
        document.getElementById('__ptr')?.remove();
        const i = document.createElement('img');
        i.id = '__ptr';
        i.src = src;
        Object.assign(i.style, {
          position: 'fixed',
          left: '0',
          top: '0',
          width: '21px',
          height: '30px',
          zIndex: '2147483647',
          pointerEvents: 'none',
          transform: `translate(${x - 1}px,${y - 1}px)`,
        });
        document.documentElement.appendChild(i);
      },
      { src: ptr, x: s.cur.x, y: s.cur.y },
    );
    await page.mouse.move(s.cur.x, s.cur.y);
  };
  const put = (x, y) =>
    Promise.all([
      page.mouse.move(x, y),
      page.evaluate(
        ([x, y]) => {
          const p = document.getElementById('__ptr');
          if (p) p.style.transform = `translate(${x - 1}px,${y - 1}px)`;
        },
        [x, y],
      ),
    ]);
  s.moveTo = async (x, y, slow = 1) => {
    const dx = x - s.cur.x,
      dy = y - s.cur.y,
      dist = Math.hypot(dx, dy);
    const dur = Math.min(0.9, Math.max(0.35, 0.25 + dist / 1500)) * slow * 1000;
    const nx = dist ? -dy / dist : 0,
      ny = dist ? dx / dist : 0,
      bend = 0.06 * dist;
    const t0 = Date.now();
    for (;;) {
      const q = Math.min(1, (Date.now() - t0) / dur),
        e = q * q * (3 - 2 * q),
        a = bend * Math.sin(Math.PI * q);
      await put(Math.round(s.cur.x + dx * e + nx * a), Math.round(s.cur.y + dy * e + ny * a));
      if (q >= 1) break;
      await s.sleep(14);
    }
    s.cur = { x, y };
  };
  s.click = async () => {
    await page.mouse.down();
    await s.sleep(90);
    await page.mouse.up();
  };
  s.centre = async (loc, fx = 0.5, fy = 0.5) => {
    const bb = await loc.boundingBox();
    return [Math.round(bb.x + bb.width * fx), Math.round(bb.y + bb.height * fy)];
  };
  s.clickOn = async (loc, slow = 1.2, fx = 0.5, fy = 0.5) => {
    const [x, y] = await s.centre(loc, fx, fy);
    await s.moveTo(x, y, slow);
    await s.sleep(250);
    await s.click();
  };
  s.hoverOn = async (loc, slow = 1.3, fx = 0.5, fy = 0.5) => {
    const [x, y] = await s.centre(loc, fx, fy);
    await s.moveTo(x, y, slow);
  };
  s.until = async (t) => {
    const w = s.T0 + t * 1000 - Date.now();
    if (w > 0) await s.sleep(w);
  };
  s.wheel = async (notches, at) => {
    if (at) await s.moveTo(at[0], at[1], 1.3);
    for (let i = 0; i < notches; i++) {
      await page.mouse.wheel(0, 100);
      await s.sleep(150);
    }
  };
  // Capture: CDP screencast of the page only (no other window, address bar or taskbar can appear).
  s.size = async () => {
    s.cdp = s.cdp || (await page.context().newCDPSession(page));
    await s.cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
  };
  s.record = async (name) => {
    await s.size();
    const dir = SV + 'takes/' + name + '/';
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    s.frames = [];
    s.dir = dir;
    s.onFrame = async ({ data, metadata, sessionId }) => {
      const file = dir + String(s.frames.length).padStart(6, '0') + '.jpg';
      writeFileSync(file, Buffer.from(data, 'base64'));
      s.frames.push([metadata.timestamp, file]);
      await s.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    };
    s.cdp.on('Page.screencastFrame', s.onFrame);
    await s.cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 95,
      maxWidth: 1920,
      maxHeight: 1080,
      everyNthFrame: 1,
    });
    await s.sleep(1200);
    s.T0 = Date.now();
    s.log = [];
    s.mark('start');
  };
  s.stop = async (name) => {
    s.mark('end');
    const tEnd = Date.now() / 1000;
    await s.sleep(300);
    await s.cdp.send('Page.stopScreencast');
    s.cdp.off('Page.screencastFrame', s.onFrame);
    const t0 = s.T0 / 1000;
    const fr = s.frames.filter(([t]) => t <= tEnd + 0.2);
    // the frame shown at take time 0 is the last one before T0
    let i0 = 0;
    for (let i = 0; i < fr.length; i++) if (fr[i][0] <= t0) i0 = i;
    const use = fr.slice(i0);
    let list = '';
    for (let i = 0; i < use.length; i++) {
      const a = Math.max(use[i][0], t0),
        b = i + 1 < use.length ? use[i + 1][0] : tEnd;
      const d = Math.max(0.001, b - a);
      list += `file '${use[i][1]}'\nduration ${d.toFixed(4)}\n`;
    }
    list += `file '${use[use.length - 1][1]}'\n`;
    writeFileSync(s.dir + 'list.txt', list);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      s.dir + 'list.txt',
      '-vf',
      'fps=30,scale=1920:1080:flags=lanczos,setsar=1',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '14',
      '-pix_fmt',
      'yuv420p',
      SV + 'takes/' + name + '.mp4',
    ]);
    writeFileSync(SV + 'logs/' + name + '.json', JSON.stringify(s.log));
    console.log('frames', use.length, 'take', name + '.mp4');
  };
  s.shot = (name) => page.screenshot({ path: SV + 'build/' + name + '.png' });
  s.cdp = null;
  s.done = async () => {
    await page.evaluate(() => document.getElementById('__ptr')?.remove()).catch(() => {});
    await b.close().catch(() => {});
  };
  return s;
}
