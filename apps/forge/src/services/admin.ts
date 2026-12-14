import type { LastReport } from '../domain/personal-data';
import type { Deps, Settings, SweepRecord } from '../ports';
import { type DemoStatus, demoStatus } from './demo';
import { ADMINS_ONLY, BAD_DAYS, UserError } from './errors';
import { sweepAsks } from './sweep';

/** Check asks now runs inside a resolver call, which Forge stops after 25 seconds. */
export const CHECK_NOW_BUDGET_MS = 15_000;

export interface AdminView {
  demo: DemoStatus;
  settings: Settings;
  lastSweep: SweepRecord | null;
  privacy: LastReport | null;
}

/** The admin page is only shown to Jira admins; its resolver checks again. */
export async function requireAdmin(d: Deps): Promise<void> {
  if (!(await d.demo.isAdmin())) throw new UserError(ADMINS_ONLY);
}

export async function adminView(d: Deps): Promise<AdminView> {
  const [demo, settings, lastSweep, privacy] = await Promise.all([
    demoStatus(d),
    d.state.settings(),
    d.state.lastSweep(),
    d.state.lastReport(),
  ]);
  return { demo, settings, lastSweep, privacy };
}

export async function saveSettings(input: { staleDays: unknown }, d: Deps): Promise<Settings> {
  const days = input.staleDays;
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > 30) {
    throw new UserError(BAD_DAYS);
  }
  const settings = { staleDays: days };
  await d.state.saveSettings(settings);
  d.log.info('settings saved', settings);
  return settings;
}

export async function checkAsksNow(d: Deps): Promise<SweepRecord> {
  const result = await sweepAsks(d, CHECK_NOW_BUDGET_MS);
  return { ...result, finishedAt: d.clock.now() };
}
