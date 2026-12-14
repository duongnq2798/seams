import Resolver from '@forge/resolver';
import { actionHandlers } from './handlers/actions';
import { adminCalls, type Call, pageCalls, panelCalls } from './handlers/resolvers';
import { forgeDeps } from './infra/deps';
import { ensureSchema } from './infra/forge-sql';
import { errorName } from './services/errors';
import { LIFECYCLE_REPORT_MS, reportPersonalData } from './services/privacy';
import { sweepAsks } from './services/sweep';

function resolverOf(calls: Record<string, (call: Call) => Promise<unknown>>) {
  const resolver = new Resolver();
  for (const [name, run] of Object.entries(calls)) {
    resolver.define(name, ({ payload, context }) => run({ payload, context }) as never);
  }
  return resolver.getDefinitions();
}

export const pageResolver = resolverOf(pageCalls(forgeDeps));
export const panelResolver = resolverOf(panelCalls(forgeDeps));
export const adminResolver = resolverOf(adminCalls(forgeDeps));

export async function hourlySweep(): Promise<void> {
  await sweepAsks(forgeDeps());
}

export async function weeklyPrivacy(): Promise<void> {
  await reportPersonalData(forgeDeps());
}

/** Install and upgrade: create the table before the first ask, then report if a report is due. */
export async function onLifecycle(): Promise<void> {
  await ensureSchema();
  const d = forgeDeps();
  try {
    await reportPersonalData(d, LIFECYCLE_REPORT_MS);
  } catch (error) {
    d.log.warn('personal data report failed', { error: errorName(error) });
  }
}

const actions = actionHandlers(forgeDeps);
export const waitingOnOthersAction = actions.waitingOnOthers;
export const othersWaitingOnUsAction = actions.othersWaitingOnUs;
