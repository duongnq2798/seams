import { useCallback, useEffect, useState } from 'react';
import type { PageData, SeamView } from '../../src/services/page';
import { AskDialog } from './AskDialog';
import { call } from './api';
import { ageText, askText, coverageText, KIND_LABEL, STATE_TEXT, seamTags } from './format';

function SeamRow({ seam, onAsk, now }: { seam: SeamView; onAsk?: () => void; now: number }) {
  const [why, setWhy] = useState(false);
  return (
    <li className="seam">
      <div className="row">
        <strong>{seam.weWait ? seam.theirsKey : seam.mineKey}</strong>
        <span className="tag">{KIND_LABEL[seam.kind]}</span>
        <span>{seam.otherTeam.name}</span>
        <span className="muted">waiting {ageText(seam.since, now)}</span>
        {seamTags(seam).map((tag) => (
          <span key={tag} className="tag warn">
            {tag}
          </span>
        ))}
        <span className="muted">{seam.weWait ? askText(seam.ask, now) : ''}</span>
      </div>
      <div className="row">
        <span className="muted">
          {seam.weWait
            ? `Blocks our ${seam.mineKey}`
            : `Our ${seam.mineKey} holds up ${seam.theirsKey}`}
          {seam.contact ? ` · ${seam.contact.name ?? ''} ${seam.contact.reason}` : ''}
        </span>
      </div>
      <div className="row">
        {onAsk && (
          <button type="button" className="primary" onClick={onAsk}>
            Ask
          </button>
        )}
        <button type="button" onClick={() => setWhy(!why)} aria-expanded={why}>
          Why
        </button>
      </div>
      {why && <p className="path">{seam.path.join(' → ')}</p>}
    </li>
  );
}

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
          <ul>
            {waiting.map((s) => (
              <SeamRow key={s.id} seam={s} now={now} onAsk={() => setAsking(s.id)} />
            ))}
          </ul>
        </section>
      )}
      {theirs.length > 0 && (
        <section>
          <h2>Other teams waiting on us</h2>
          <ul>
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
