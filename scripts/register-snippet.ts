// Prints a browser snippet that registers every Seams query for one app.
// Usage: node scripts/register-snippet.ts <app uuid>
// Paste the output into the console of a signed-in Jira tab on a site where the app is installed.
// The snippet returns the JSON entry to merge into apps/forge/src/queries/keys.json.
import { createHash } from 'node:crypto';
import { QUERIES } from '../apps/forge/src/queries/cypher.ts';

const appId = process.argv[2] ?? '';
if (!/^[0-9a-f-]{36}$/i.test(appId)) {
  console.error('Give the app UUID, for example 1208db1e-0000-4000-8000-000000000000.');
  process.exit(1);
}
const queries = Object.fromEntries(
  Object.entries(QUERIES).map(([name, cypher]) => [
    name,
    { cypher, sha256: createHash('sha256').update(cypher).digest('hex') },
  ]),
);
console.log(`(async () => {
  const appId = 'ari:cloud:ecosystem::app/${appId}';
  const queries = ${JSON.stringify(queries)};
  const out = {};
  for (const [name, q] of Object.entries(queries)) {
    const r = await fetch('/gateway/api/twg/cypher-queries', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId,
        name: 'seams_' + name.toLowerCase() + '_' + q.sha256.slice(0, 8),
        cypher: q.cypher,
        paramsSchema: [{ name: 'id', required: true, type: 'ARI' }],
      }),
    });
    const text = await r.text();
    if (r.status !== 201) throw new Error(name + ': ' + r.status + ' ' + text);
    out[name] = { key: JSON.parse(text).queryKey, sha256: q.sha256 };
  }
  return JSON.stringify({ '${appId}': out }, null, 2);
})()`);
