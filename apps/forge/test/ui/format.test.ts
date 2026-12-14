import { describe, expect, it } from 'vitest';
import { NOT_RECORDED } from '../../src/services/errors';
import { ageText, askText, coverageText, endsDialog, seamTags } from '../../ui/page/format';

const NOW = Date.parse('2026-12-14T10:00:00.000Z');

describe('format', () => {
  it('writes ages in minutes, hours, then days', () => {
    expect(ageText('2026-12-14T09:58:00.000Z', NOW)).toBe('2m');
    expect(ageText('2026-12-13T09:00:00.000Z', NOW)).toBe('25h');
    expect(ageText('2026-12-09T10:00:00.000Z', NOW)).toBe('5d');
    expect(ageText(null, NOW)).toBe('unknown');
  });

  it('writes ask states', () => {
    expect(askText(null, NOW)).toBe('Not asked');
    expect(askText({ status: 'open', createdAt: '2026-12-14T07:00:00.000Z' }, NOW)).toBe(
      'Asked 3h ago',
    );
    expect(askText({ status: 'stale', createdAt: '2026-12-10T10:00:00.000Z' }, NOW)).toBe(
      'No reply for 4d',
    );
    expect(askText({ status: 'answered', createdAt: '2026-12-10T10:00:00.000Z' }, NOW)).toBe(
      'Answered',
    );
  });

  it('writes the coverage line', () => {
    expect(coverageText({ graph: 7, jira: 9, truncated: false })).toBe(
      'Graph sees 7 of 9 cross-team links. New links take about a minute; older links may not be synced.',
    );
    expect(coverageText({ graph: 3, jira: 3, truncated: false })).toBe(
      'Graph sees all 3 cross-team links.',
    );
    expect(coverageText({ graph: 3, jira: 100, truncated: true })).toBe(
      'Graph sees 3 of at least 100 cross-team links.',
    );
    expect(coverageText(null)).toBe('');
  });

  it('tags unowned and unknown-status seams', () => {
    expect(seamTags({ unowned: true, statusKnown: true })).toEqual(['Unowned']);
    expect(seamTags({ unowned: false, statusKnown: false })).toEqual(['Status unknown']);
    expect(seamTags({ unowned: false, statusKnown: true })).toEqual([]);
  });

  it('ends the ask dialog when the comment already went out', () => {
    expect(endsDialog(NOT_RECORDED)).toBe(true);
    expect(endsDialog('Pick someone from the list.')).toBe(false);
  });
});
