import { useCallback, useEffect, useState } from 'react';
import type { PageData, SeamView } from '../../src/services/page';
import { AskDialog } from '../shared/AskDialog';
import { call } from '../shared/api';
import {
  COVERAGE_HELP,
  coverageText,
  oldestFirst,
  STATE_TEXT,
  updatedText,
  withTeam,
} from '../shared/format';
import { PairPanel } from '../shared/PairPanel';
import { SeamMap } from '../shared/SeamMap';
import { SeamRow } from '../shared/SeamRow';

const MINUTE = 60_000;

function SeamList(props: {
  title: string;
  seams: SeamView[];
  now: number;
  onAsk?: (seamId: string) => void;
}) {
  if (props.seams.length === 0) return null;
  return (
    <section>
      <h2>
        {props.title} <span className="count">{props.seams.length}</span>
      </h2>
      <ul className="seams">
        {props.seams.map((s) => (
          <SeamRow
            key={s.id}
            seam={s}
            now={props.now}
            onAsk={props.onAsk ? () => props.onAsk?.(s.id) : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

export function App() {
  const [page, setPage] = useState<PageData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (teamId?: string, refresh = false) => {
    setError('');
    setLoading(true);
    try {
      const next = await call<PageData>('getPage', { teamId, refresh });
      setPage(next);
      setNow(Date.now());
      setSelected((current) => (next.pairs.some((p) => p.team.id === current) ? current : null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  if (!page) {
    return (
      <main>
        <h1>Seams</h1>
        {error ? (
          <>
            <p className="error" role="alert">
              {error}
            </p>
            <button type="button" onClick={() => void load()}>
              Try again
            </button>
          </>
        ) : (
          <p className="loading">Reading the Teamwork Graph…</p>
        )}
      </main>
    );
  }

  const team = page.team;
  const pair = page.pairs.find((p) => p.team.id === selected) ?? null;
  const waiting = withTeam(oldestFirst(page.seams.filter((s) => s.weWait)), selected);
  const theirs = withTeam(oldestFirst(page.seams.filter((s) => !s.weWait)), selected);
  const stateText = STATE_TEXT[page.state];
  return (
    <main aria-busy={loading}>
      <header className="topbar">
        <h1>Seams</h1>
        {page.teams.length > 0 && (
          <select
            aria-label="Team"
            value={team?.id ?? ''}
            disabled={loading}
            onChange={(e) => void load(e.target.value)}
          >
            {page.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <span className="spacer" />
        <button type="button" onClick={() => void load(team?.id, true)} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>
      {team && (
        <div className="coverage">
          <span>
            {[coverageText(page.coverage), updatedText(page.builtAt, now)]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button
            type="button"
            className="help-toggle"
            aria-expanded={help}
            aria-label="How Seams counts links"
            onClick={() => setHelp(!help)}
          >
            ?
          </button>
        </div>
      )}
      {help && <p className="help">{COVERAGE_HELP}</p>}
      {page.notes.map((n) => (
        <p key={n} className="notice">
          {n}
        </p>
      ))}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {stateText && <div className="empty">{stateText}</div>}
      {team && page.pairs.length > 0 && (
        <div className="overview">
          <SeamMap
            team={team}
            pairs={page.pairs}
            now={now}
            selected={selected}
            onSelect={setSelected}
          />
          {pair ? (
            <PairPanel
              pair={pair}
              history={page.history}
              now={now}
              onClose={() => setSelected(null)}
            />
          ) : (
            <p className="muted map-hint">
              Pick a team on the map to see only its seams with {team.name}, how fast it answers,
              and the asks so far.
            </p>
          )}
        </div>
      )}
      <SeamList title="Waiting on other teams" seams={waiting} now={now} onAsk={setAsking} />
      <SeamList title="Other teams waiting on us" seams={theirs} now={now} />
      {asking && team && (
        <AskDialog
          teamId={team.id}
          seamId={asking}
          onClose={(sent) => {
            setAsking(null);
            if (sent) void load(team.id, true);
          }}
        />
      )}
    </main>
  );
}
