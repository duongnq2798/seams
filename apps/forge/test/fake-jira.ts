import type { Route } from '@forge/api';
import type { JiraAs, Reply } from '../src/infra/jira';
import type { Identity } from '../src/ports';

export interface JiraCall {
  as: Identity;
  method: string;
  path: string;
  body: unknown;
}

type Handler = (call: JiraCall) => Reply;

/** Scripted Jira: handlers match `METHOD path-without-query` exactly, or by RegExp. */
export class FakeJira {
  readonly calls: JiraCall[] = [];
  private readonly handlers: [string | RegExp, Handler][] = [];

  on(match: string | RegExp, handler: Handler | Reply): this {
    this.handlers.push([match, typeof handler === 'function' ? handler : () => handler]);
    return this;
  }

  readonly as: JiraAs = (identity) => ({
    request: async (path: Route, init = {}) => {
      const call: JiraCall = {
        as: identity,
        method: init.method ?? 'GET',
        path: (path as unknown as { value: string }).value,
        body: init.body,
      };
      this.calls.push(call);
      const target = `${call.method} ${call.path.split('?')[0]}`;
      const found = this.handlers.find(([m]) =>
        typeof m === 'string' ? m === target : m.test(target),
      );
      if (!found) throw new Error(`No fake for ${target}`);
      return found[1](call);
    },
  });
}
