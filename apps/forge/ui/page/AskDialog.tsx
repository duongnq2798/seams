import { useEffect, useState } from 'react';
import type { AskDraft } from '../../src/services/asks';
import { call } from './api';
import { endsDialog } from './format';

interface Props {
  teamId: string;
  seamId: string;
  onClose: (sent: boolean) => void;
}

export function AskDialog({ teamId, seamId, onClose }: Props) {
  const [draft, setDraft] = useState<AskDraft | null>(null);
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    call<AskDraft>('askDraft', { teamId, seamId }).then(
      (d) => {
        setDraft(d);
        setRecipient(d.suggestedAccountId ?? d.recipients[0]?.accountId ?? '');
        setMessage(d.message);
      },
      (e: Error) => setError(e.message),
    );
  }, [teamId, seamId]);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await call('sendAsk', { teamId, seamId, recipientAccountId: recipient, message });
      onClose(true);
    } catch (e) {
      const text = (e as Error).message;
      setError(text);
      setBusy(endsDialog(text));
      setSent(endsDialog(text));
    }
  };

  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label="Ask the other team">
      <h2>Ask {draft?.seam.otherTeam.name ?? 'the other team'}</h2>
      {draft && (
        <>
          <p className="muted">
            Comment on {draft.seam.waitingOnKey}. {draft.seam.contact?.reason}
          </p>
          <label>
            To
            <select value={recipient} onChange={(e) => setRecipient(e.target.value)}>
              {draft.recipients.map((r) => (
                <option key={r.accountId} value={r.accountId}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Message
            <textarea
              rows={5}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <p className="muted">
            Posted as you, starting with a mention, ending with "(sent with Seams)".
          </p>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="button" onClick={() => onClose(sent)} disabled={busy && !sent}>
          {sent ? 'Close' : 'Cancel'}
        </button>
        <button
          type="button"
          className="primary"
          onClick={send}
          disabled={!draft || !recipient || busy}
        >
          {busy ? 'Sending' : 'Send'}
        </button>
      </div>
    </div>
  );
}
