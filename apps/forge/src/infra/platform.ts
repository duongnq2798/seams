import api, { getAppContext } from '@forge/api';
import { appIdOf } from '../domain/ari';
import type { Logger } from '../ports';
import type { GraphTransport } from './graph';

/** One JSON line per log entry; never issue text, names or emails. */
export const consoleLog: Logger = {
  info: (message, data) => console.log(JSON.stringify({ level: 'info', message, ...data })),
  warn: (message, data) => console.warn(JSON.stringify({ level: 'warn', message, ...data })),
};

/** The graph as the viewer. A non-JSON reply becomes a GraphQL-style error. */
export const forgeGraph: GraphTransport = async (query, variables) => {
  const response = await api.asUser().requestTeamworkGraph(query, variables);
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    const hint = response.status === 429 ? ' too many requests' : '';
    return { errors: [{ message: `HTTP ${response.status}${hint}` }] };
  }
};

/** This app's UUID, read from the invocation context. */
export function currentAppId(): string | null {
  try {
    const ari = getAppContext().appAri as unknown as { appId?: unknown; toString(): string };
    return typeof ari.appId === 'string' ? ari.appId : appIdOf(String(ari));
  } catch {
    return null;
  }
}
