import { useEffect, useRef, useState } from 'react';
import type { AskDraft } from '../../src/services/asks';
import { call } from './api';
import { endsDialog, previewText } from './format';

interface Props {
  teamId: string;
  seamId: string;
  onClose: (sent: boolean) => void;
  /** Inside the issue panel: drawn in place, not over the page. */
  inline?: boolean;
}

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

export function AskDialog({ teamId, seamId, onClose, inline = false }: Props) {
  const [draft, setDraft] = useState<AskDraft | null>(null);
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const firstField = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    call<AskDraft>('askDraft', { teamId, seamId, timeZone: browserTimeZone() }).then(
      (d) => {
        setDraft(d);
        setRecipient(d.suggestedAccountId ?? d.recipients[0]?.accountId ?? '');
        setMessage(d.message);
      },
      (e: Error) => setError(e.message),
    );
  }, [teamId, seamId]);

  useEffect(() => {
    if (draft) firstField.current?.focus();
  }, [draft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (!busy || sent)) onClose(sent);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, sent, onClose]);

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

  const otherTeam = draft?.seam.otherTeam.name ?? 'the other team';
  const name = draft?.recipients.find((r) => r.accountId === recipient)?.name ?? 'them';
  const dialog = (
    <div
      className={inline ? 'dialog inline' : 'dialog'}
      role="dialog"
      aria-modal={!inline}
      aria-labelledby="ask-title"
    >
      <h2 id="ask-title">Ask {otherTeam}</h2>
      {!draft && !error && <p className="loading">Preparing the ask…</p>}
      {draft && (
        <>
          <p className="muted">
            A comment on <span className="key">{draft.seam.waitingOnKey}</span>, posted as you.
          </p>
          {draft.recipients.length === 0 ? (
            <p className="notice">
              Seams found no one in {otherTeam} to ask. Open {draft.seam.waitingOnKey} and comment
              there instead.
            </p>
          ) : (
            <label className="field">
              To
              <select
                ref={firstField}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              >
                {draft.recipients.map((r) => (
                  <option key={r.accountId} value={r.accountId}>
                    {r.name}
                  </option>
                ))}
              </select>
              {draft.seam.contact &&
                (!draft.seam.contact.accountId || draft.seam.contact.accountId === recipient) && (
                  <span className="hint">{draft.seam.contact.reason}</span>
                )}
            </label>
          )}
          <label className="field">
            Message
            <textarea
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <div className="field">
            <span>Preview</span>
            <div className="preview">{previewText(name, message)}</div>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button
          type="button"
          className="subtle"
          onClick={() => onClose(sent)}
          disabled={busy && !sent}
        >
          {sent ? 'Close' : 'Cancel'}
        </button>
        <button
          type="button"
          className="primary"
          onClick={send}
          disabled={!draft || !recipient || busy}
        >
          {busy && !sent ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  );
  return inline ? dialog : <div className="blanket">{dialog}</div>;
}
