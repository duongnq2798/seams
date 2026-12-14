import { useCallback, useEffect, useState } from 'react';
import type { PageData } from '../../src/services/page';
import { AskDialog } from '../shared/AskDialog';
import { call } from '../shared/api';
import { coverageText, STATE_TEXT } from '../shared/format';
import { SeamRow } from '../shared/SeamRow';

export function App() {
  const [page, setPage] = useState<PageData | null>(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const now = Date.now();

  const load = useCallback(async (teamId?: string, refresh = false) => {
    setError('');
    try {
      setPage(await call<PageData>('getPage', { teamId, refresh }));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error && !page) return <p className="error">{error}</p>;
  if (!page) return <p className="muted">Loading seams…</p>;

  const waiting = page.seams.filter((s) => s.weWait);
  const theirs = page.seams.filter((s) => !s.weWait);
  return (
    <main>
      <header className="row">
        <h1>Seams</h1>
        {page.teams.length > 0 && (
          <select
            aria-label="Team"
            value={page.team?.id ?? ''}
            onChange={(e) => void load(e.target.value)}
          >
            {page.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" onClick={() => void load(page.team?.id, true)}>
          Refresh
        </button>
      </header>
      <p className="muted">{coverageText(page.coverage)}</p>
      {page.notes.map((n) => (
        <p key={n} className="note">
          {n}
        </p>
      ))}
      {error && <p className="error">{error}</p>}
      {STATE_TEXT[page.state] && <p>{STATE_TEXT[page.state]}</p>}
      {waiting.length > 0 && (
        <section>
          <h2>Waiting on other teams</h2>
          <ul className="seams">
            {waiting.map((s) => (
              <SeamRow key={s.id} seam={s} now={now} onAsk={() => setAsking(s.id)} />
            ))}
          </ul>
        </section>
      )}
      {theirs.length > 0 && (
        <section>
          <h2>Other teams waiting on us</h2>
          <ul className="seams">
            {theirs.map((s) => (
              <SeamRow key={s.id} seam={s} now={now} />
            ))}
          </ul>
        </section>
      )}
      {asking && page.team && (
        <AskDialog
          teamId={page.team.id}
          seamId={asking}
          onClose={(sent) => {
            setAsking(null);
            if (sent) void load(page.team?.id, true);
          }}
        />
      )}
    </main>
  );
}
