import { router } from '@forge/bridge';
import { Fragment, useState } from 'react';
import { SEAM_QUERIES } from '../../src/queries/cypher';
import type { SeamView } from '../../src/services/page';
import {
  ageText,
  askButton,
  askText,
  contactText,
  KIND_LABEL,
  relationText,
  seamTags,
  waitTone,
} from './format';

interface Props {
  seam: SeamView;
  now: number;
  /** Given when the viewer may ask from here; only rows where we wait show Ask. */
  onAsk?: () => void;
}

export function SeamRow({ seam, now, onAsk }: Props) {
  const [why, setWhy] = useState(false);
  const tone = waitTone(seam.since, now);
  const ask = askButton(seam.ask, now);
  return (
    <li className={`seam tone-${tone}`}>
      <div className="seam-main">
        <span className="key">{seam.waitingOnKey}</span>
        <span className="chip">{KIND_LABEL[seam.kind]}</span>
        <span className="team">{seam.otherTeam.name}</span>
        <span className={`wait wait-${tone}`}>waiting {ageText(seam.since, now)}</span>
        {seamTags(seam).map((tag) => (
          <span key={tag} className="chip chip-warn">
            {tag}
          </span>
        ))}
        {seam.weWait && <span className="ask-state">{askText(seam.ask, now)}</span>}
      </div>
      <p className="seam-sub">
        {relationText(seam)}
        {seam.contact ? ` · ${contactText(seam.contact)}` : ''}
      </p>
      <div className="seam-actions">
        {onAsk && seam.weWait && (
          <button type="button" className="primary" onClick={onAsk} disabled={ask.disabled}>
            {ask.label}
          </button>
        )}
        <button type="button" className="subtle" onClick={() => setWhy(!why)} aria-expanded={why}>
          Why
        </button>
        <button
          type="button"
          className="subtle"
          onClick={() => void router.open(`/browse/${seam.waitingOnKey}`)}
        >
          Open {seam.waitingOnKey}
        </button>
      </div>
      {why && (
        <p className="path">
          {seam.path.map((hop, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the path has a fixed length and order; a hop can repeat a name.
            <Fragment key={i}>
              {i > 0 && (
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              )}
              <span className="hop">{hop}</span>
            </Fragment>
          ))}
          <span className="query">from {SEAM_QUERIES[seam.kind]}</span>
        </p>
      )}
    </li>
  );
}
