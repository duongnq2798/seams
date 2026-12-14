export const SIGNATURE = '(sent with Seams)';

const text = (t: string) => ({ type: 'text', text: t });
const paragraph = (content: unknown[]) => ({ type: 'paragraph', content });

/** The ask comment: "Hi @name, <first line>", the other lines, then the signature. */
export function askAdf(recipientAccountId: string, message: string): unknown {
  const [first = '', ...rest] = message.split('\n').map((line) => line.trimEnd());
  return {
    type: 'doc',
    version: 1,
    content: [
      paragraph([
        text('Hi '),
        { type: 'mention', attrs: { id: recipientAccountId } },
        text(first ? `, ${first}` : ','),
      ]),
      ...rest.map((line) => paragraph(line ? [text(line)] : [])),
      paragraph([text(SIGNATURE)]),
    ],
  };
}
