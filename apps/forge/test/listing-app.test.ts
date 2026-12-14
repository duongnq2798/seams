import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { QUERIES, type QueryName } from '../src/queries/cypher';
import { hashOf, KEYS } from '../src/queries/registry';

const ENTRY = 'e5166bc4-8bd1-45c8-9ab9-5618ae8f761b';
const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const listing = JSON.parse(read('../listing.json')) as { appId: string };

describe('the listing app', () => {
  it('keeps the Codegeist entry id in the committed manifest', () => {
    expect(read('../manifest.yml')).toContain(`  id: ari:cloud:ecosystem::app/${ENTRY}\n`);
  });

  it('is a different app with every query registered for the current text', () => {
    expect(listing.appId).toMatch(/^[0-9a-f-]{36}$/);
    expect(listing.appId).not.toBe(ENTRY);
    for (const app of [ENTRY, listing.appId]) {
      for (const name of Object.keys(QUERIES) as QueryName[]) {
        expect(KEYS[app]?.[name]?.sha256, `${app} ${name}`).toBe(hashOf(QUERIES[name]));
      }
    }
  });

  it('swaps the id for one command and restores it', () => {
    const script = read('../scripts/deploy-listing.sh');
    expect(script).toContain(`entry_id="${ENTRY}"`);
    expect(script).toContain('trap restore EXIT');
  });
});
