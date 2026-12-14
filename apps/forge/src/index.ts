import Resolver from '@forge/resolver';
import { actionHandlers } from './handlers/actions';
import { adminCalls, type Call, pageCalls, panelCalls } from './handlers/resolvers';
import { forgeDeps } from './infra/deps';
import { ensureSchema } from './infra/forge-sql';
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

/** Install and upgrade: create the table before the first ask. */
export async function onLifecycle(): Promise<void> {
  await ensureSchema();
}

const actions = actionHandlers(forgeDeps);
export const waitingOnOthersAction = actions.waitingOnOthers;
export const othersWaitingOnUsAction = actions.othersWaitingOnUs;
