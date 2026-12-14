import { describe, expect, it } from 'vitest';
import { appIdOf, TEAM_ID_RE, teamAri, teamIdOf, userAri } from '../../src/domain/ari';

const TEAM = 'c818b7e6-0000-4000-8000-000000000001';

describe('ari', () => {
  it('builds and reads team ARIs', () => {
    expect(teamAri(TEAM)).toBe(`ari:cloud:identity::team/${TEAM}`);
    expect(teamIdOf(`ari:cloud:identity::team/${TEAM}`)).toBe(TEAM);
    expect(teamIdOf('ari:cloud:identity::user/abc')).toBeNull();
  });

  it('builds user ARIs and reads app ids', () => {
    expect(userAri('557058:abc')).toBe('ari:cloud:identity::user/557058:abc');
    expect(appIdOf(`ari:cloud:ecosystem::app/${TEAM}`)).toBe(TEAM);
    expect(appIdOf('nonsense')).toBeNull();
  });

  it('accepts only UUID team ids', () => {
    expect(TEAM_ID_RE.test(TEAM)).toBe(true);
    expect(TEAM_ID_RE.test('x" OR 1=1')).toBe(false);
  });
});
