import { describe, expect, it } from 'vitest';
import { QUERIES, QUERY_NAMES } from '../../src/queries/cypher';
import { hashOf, KEYS, type KeyFile, keyLookup } from '../../src/queries/registry';

describe('query registry', () => {
  it('hashes with sha256 hex', () => {
    expect(hashOf('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('returns a key whose hash matches the current text', () => {
    const file: KeyFile = {
      app1: { Q_BLOCKED_BY: { key: 'k1', sha256: hashOf(QUERIES.Q_BLOCKED_BY) } },
    };
    expect(keyLookup(file, 'app1')('Q_BLOCKED_BY')).toBe('k1');
  });

  it('ignores a key whose hash is stale, a missing name and an unknown app', () => {
    const file: KeyFile = { app1: { Q_BLOCKED_BY: { key: 'k1', sha256: hashOf('old text') } } };
    expect(keyLookup(file, 'app1')('Q_BLOCKED_BY')).toBeNull();
    expect(keyLookup(file, 'app1')('Q_BLOCKING')).toBeNull();
    expect(keyLookup(file, null)('Q_BLOCKED_BY')).toBeNull();
  });

  it('keeps every committed key in step with its Cypher text', () => {
    for (const [appId, entry] of Object.entries(KEYS)) {
      for (const name of QUERY_NAMES) {
        expect(entry[name]?.sha256, `${appId} ${name}`).toBe(hashOf(QUERIES[name]));
      }
    }
  });

  it('uses only directed patterns and no COUNT', () => {
    for (const text of Object.values(QUERIES)) {
      expect(text).not.toMatch(/count\s*\(/i);
      for (const m of text.matchAll(/(<?-)\[[^\]]*\](->?)/g)) {
        expect(m[1] === '<-' || m[2] === '->', m[0]).toBe(true);
      }
    }
  });
});
