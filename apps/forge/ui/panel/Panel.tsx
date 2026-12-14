import { useCallback, useEffect, useState } from 'react';
import type { PanelData } from '../../src/services/page';
import { AskDialog } from '../shared/AskDialog';
import { call } from '../shared/api';
import { oldestFirst, panelIntro } from '../shared/format';
import { SeamRow } from '../shared/SeamRow';

export function Panel() {
  const [data, setData] = useState<PanelData | null>(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await call<PanelData>('getPanel'));
      setNow(Date.now());
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!data) {
    return (
      <main className="panel">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <p className="loading">Reading the Teamwork Graph…</p>
        )}
      </main>
    );
  }

  return (
    <main className="panel">
      <p className="panel-intro">{panelIntro(data)}</p>
      {data.notes.map((n) => (
        <p key={n} className="notice">
          {n}
        </p>
      ))}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {data.seams.length > 0 && (
        <ul className="seams">
          {oldestFirst(data.seams).map((s) => (
            <SeamRow
              key={s.id}
              seam={s}
              now={now}
              onAsk={data.canAsk ? () => setAsking(s.id) : undefined}
            />
          ))}
        </ul>
      )}
      {asking && data.team && (
        <AskDialog
          inline
          teamId={data.team.id}
          seamId={asking}
          onClose={(sent) => {
            setAsking(null);
            if (sent) void load();
          }}
        />
      )}
    </main>
  );
}
