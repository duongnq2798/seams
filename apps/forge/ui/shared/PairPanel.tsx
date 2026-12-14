import type { AskStatus, PairSummary } from '@seams/core';
import type { AskHistoryItem } from '../../src/services/page';
import { ageText, durationText } from './format';

const STATUS_WORD: Record<AskStatus, string> = {
  open: 'Waiting for a reply',
  answered: 'Answered',
  resolved: 'Resolved',
  stale: 'No reply',
};

interface Props {
  pair: PairSummary;
  history: AskHistoryItem[];
  now: number;
  onClose: () => void;
}

export function PairPanel({ pair, history, now, onClose }: Props) {
  const asks = history.filter((h) => h.otherTeamId === pair.team.id).slice(0, 10);
  return (
    <section className="pair" aria-label={`Seams with ${pair.team.name}`}>
      <div className="topbar">
        <h3>{pair.team.name}</h3>
        <span className="spacer" />
        <button type="button" className="subtle" onClick={onClose}>
          Close
        </button>
      </div>
      <dl className="pair-stats">
        <div className="stat">
          <dt>We wait on them</dt>
          <dd>{pair.weWait}</dd>
        </div>
        <div className="stat">
          <dt>They wait on us</dt>
          <dd>{pair.theyWait}</dd>
        </div>
        <div className="stat">
          <dt>Oldest wait</dt>
          <dd>{ageText(pair.oldestSince, now)}</dd>
        </div>
        <div className="stat">
          <dt>Median reply time</dt>
          <dd>
            {pair.medianResponseMs === null ? (
              <span className="muted">Not enough asks yet</span>
            ) : (
              durationText(pair.medianResponseMs)
            )}
          </dd>
        </div>
      </dl>
      <h3>Asks</h3>
      {asks.length === 0 ? (
        <p className="muted">No asks to {pair.team.name} in the last 180 days.</p>
      ) : (
        <ul className="history">
          {asks.map((a) => (
            <li key={`${a.myIssueKey}:${a.theirIssueKey}:${a.createdAt}`}>
              <span className="key">{a.theirIssueKey}</span>
              <span className="muted">for {a.myIssueKey}</span>
              <span>{STATUS_WORD[a.status]}</span>
              <span className="when">{ageText(a.createdAt, now)} ago</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
