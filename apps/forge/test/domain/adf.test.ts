import { describe, expect, it } from 'vitest';
import { askAdf } from '../../src/domain/adf';

describe('askAdf', () => {
  it('greets with a mention on its own line, keeps lines as paragraphs and signs the comment', () => {
    expect(askAdf('acc-2', 'APP-38 is blocked.\n\nCould you share an ETA?')).toEqual({
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Hi ' },
            { type: 'mention', attrs: { id: 'acc-2' } },
            { type: 'text', text: ',' },
          ],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'APP-38 is blocked.' }] },
        { type: 'paragraph', content: [] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Could you share an ETA?' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '(sent with Seams)' }] },
      ],
    });
  });
});
