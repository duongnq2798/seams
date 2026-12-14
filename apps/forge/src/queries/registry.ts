import { createHash } from 'node:crypto';
import { QUERIES, type QueryName } from './cypher';
import keys from './keys.json';

/** App id (UUID) -> query name -> registered key and the sha256 of the text it was made from. */
export type KeyFile = Record<string, Partial<Record<QueryName, { key: string; sha256: string }>>>;

export const KEYS = keys as KeyFile;

export const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex');

/** A lookup that returns a key only when it was registered for the current text. */
export function keyLookup(file: KeyFile, appId: string | null): (name: QueryName) => string | null {
  const entry = appId ? file[appId] : undefined;
  return (name) => {
    const found = entry?.[name];
    return found && found.sha256 === hashOf(QUERIES[name]) ? found.key : null;
  };
}
