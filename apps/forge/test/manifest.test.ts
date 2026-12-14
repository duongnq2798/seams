import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Manifest {
  app: { id: string; runtime: { name: string } };
  permissions: { scopes: string[]; external?: unknown };
  modules: Record<
    string,
    {
      key: string;
      function?: string;
      handler?: string;
      resolver?: { function: string };
      resource?: string;
    }[]
  >;
  resources: { key: string; path: string }[];
  remotes?: unknown;
}

const manifest = parse(
  readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
) as Manifest;

describe('manifest', () => {
  it('keeps Runs on Atlassian: no egress, no remote, no web trigger', () => {
    expect(manifest.permissions.external).toBeUndefined();
    expect(manifest.remotes).toBeUndefined();
    expect(Object.keys(manifest.modules).filter((k) => k.startsWith('webtrigger'))).toEqual([]);
    expect(manifest.app.runtime.name).toBe('nodejs24.x');
    expect(manifest.app.id).toMatch(/^ari:cloud:ecosystem::app\/[0-9a-f-]{36}$/);
  });

  it('asks for the minimum scopes', () => {
    expect(manifest.permissions.scopes).toEqual([
      'read:jira-work',
      'write:jira-work',
      'read:jira-user',
      'storage:app',
      'read:graph:user:atlassian',
      'read:graph:team:atlassian',
      'read:graph:issue:jira',
      'manage:jira-configuration',
      'report:personal-data',
    ]);
  });

  it('reports personal data weekly, with time to finish', () => {
    expect(manifest.modules.scheduledTrigger).toEqual(
      expect.arrayContaining([
        { key: 'weekly-personal-data', function: 'privacy-fn', interval: 'week' },
      ]),
    );
    expect(manifest.modules.function).toEqual(
      expect.arrayContaining([
        { key: 'privacy-fn', handler: 'index.weeklyPrivacy', timeoutSeconds: 300 },
      ]),
    );
  });

  it('points every function and resource reference at a declaration', () => {
    const functions = new Set((manifest.modules.function ?? []).map((f) => f.key));
    const resources = new Set(manifest.resources.map((r) => r.key));
    for (const [name, list] of Object.entries(manifest.modules)) {
      if (name === 'function' || name === 'sql') continue;
      for (const m of list) {
        const fn = m.resolver?.function ?? m.function;
        if (fn) expect(functions.has(fn), `${name}.${m.key}`).toBe(true);
        if (m.resource) expect(resources.has(m.resource), `${name}.${m.key}`).toBe(true);
      }
    }
  });
  it('declares the issue panel with its own resolver and an icon', () => {
    const panel = manifest.modules['jira:issuePanel']?.[0] as unknown as Record<string, unknown>;
    expect(panel).toMatchObject({
      key: 'seams-panel',
      resource: 'panel',
      resolver: { function: 'panel-resolver-fn' },
      title: 'Seams',
      icon: 'resource:icons;seams.svg',
    });
    expect(manifest.resources).toEqual(
      expect.arrayContaining([
        { key: 'panel', path: 'static/panel' },
        { key: 'icons', path: 'assets/icons' },
      ]),
    );
  });
  it('declares the admin page with its own resolver', () => {
    expect(manifest.modules['jira:adminPage']?.[0]).toMatchObject({
      key: 'seams-admin',
      resource: 'admin',
      resolver: { function: 'admin-resolver-fn' },
    });
    expect(manifest.resources).toContainEqual({ key: 'admin', path: 'static/admin' });
  });
  it('declares the agent with two read-only actions', () => {
    const actions = manifest.modules.action as unknown as {
      key: string;
      function: string;
      actionVerb: string;
      inputs: Record<string, { required: boolean }>;
    }[];
    expect(actions.map((a) => [a.key, a.function, a.actionVerb])).toEqual([
      ['waiting-on-others', 'waiting-on-others-fn', 'GET'],
      ['others-waiting-on-us', 'others-waiting-on-us-fn', 'GET'],
    ]);
    expect(actions.every((a) => a.inputs.team?.required === false)).toBe(true);
    const agent = manifest.modules['rovo:agent']?.[0] as unknown as {
      key: string;
      actions: string[];
    };
    expect(agent).toMatchObject({
      key: 'seams-agent',
      actions: ['waiting-on-others', 'others-waiting-on-us'],
    });
  });
});
