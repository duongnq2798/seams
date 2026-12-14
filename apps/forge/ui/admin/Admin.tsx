import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../../src/ports';
import type { AdminView } from '../../src/services/admin';
import type { DemoStatus, DemoSync, RemoveResult } from '../../src/services/demo';
import { call } from '../shared/api';
import { demoText, removedText, reportText, sweepText, syncText } from '../shared/format';

const SYNC_POLL_MS = 15_000;
/** Ten minutes of polling, then the admin can reload the page. */
const SYNC_MAX_POLLS = 40;

type Busy = '' | 'load' | 'remove' | 'save' | 'check';

export function Admin() {
  const [view, setView] = useState<AdminView | null>(null);
  const [sync, setSync] = useState<DemoSync | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<Busy>('');
  const [confirming, setConfirming] = useState(false);
  const [days, setDays] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    const next = await call<AdminView>('getAdmin');
    setView(next);
    setDays(String(next.settings.staleDays));
    setNow(Date.now());
  }, []);

  useEffect(() => {
    refresh().catch((e) => setError((e as Error).message));
  }, [refresh]);

  /** The loaded demo's project, so polling restarts when a new demo loads. */
  const readyKey = view?.demo.phase === 'ready' ? view.demo.projectKey : null;
  useEffect(() => {
    setSync(null);
    if (!readyKey) return;
    let stopped = false;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      polls += 1;
      try {
        const next = await call<DemoSync | null>('demoSync');
        if (stopped) return;
        setSync(next);
        if (!next || next.seen >= next.total) return;
      } catch {
        if (stopped) return;
      }
      if (polls < SYNC_MAX_POLLS) timer = setTimeout(() => void tick(), SYNC_POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [readyKey]);

  const run = async (what: Busy, job: () => Promise<void>) => {
    setError('');
    setNotice('');
    setBusy(what);
    try {
      await job();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
      await refresh().catch(() => undefined);
    }
  };

  const showDemo = (demo: DemoStatus) => setView((v) => (v ? { ...v, demo } : v));

  const loadDemo = () =>
    run('load', async () => {
      let status = await call<DemoStatus>('startDemo');
      showDemo(status);
      while (status.phase === 'loading') {
        status = await call<DemoStatus>('stepDemo');
        showDemo(status);
      }
    });

  const removeDemo = () =>
    run('remove', async () => {
      setConfirming(false);
      setNotice(removedText(await call<RemoveResult>('removeDemo')));
    });

  const save = () =>
    run('save', async () => {
      await call<Settings>('saveSettings', { staleDays: Number(days) });
    });

  const checkNow = () =>
    run('check', async () => {
      await call('checkAsksNow');
    });

  if (!view) {
    return (
      <main className="admin">
        <h1>Seams</h1>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <p className="loading">Loading…</p>
        )}
      </main>
    );
  }

  const demo = view.demo;
  return (
    <main className="admin" aria-busy={busy !== ''}>
      <h1>Seams</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section aria-labelledby="demo-title">
        <h2 id="demo-title">Demo</h2>
        <p className="lede">
          Load demo creates one project with 24 work items spread over up to four of your teams,
          with real links between them. Waits start now and grow on their own. Remove demo moves the
          project to the Jira trash and deletes asks made on it; your teams stay.
        </p>
        <p>{demoText(demo)}</p>
        {demo.phase === 'loading' && <progress value={demo.done} max={demo.total} />}
        {sync && <p className="muted">{syncText(sync)}</p>}
        <div className="row">
          {demo.phase !== 'ready' && (
            <button type="button" className="primary" disabled={busy !== ''} onClick={loadDemo}>
              {busy === 'load'
                ? 'Loading…'
                : demo.phase === 'loading'
                  ? 'Continue loading'
                  : 'Load demo'}
            </button>
          )}
          {demo.phase !== 'none' && !confirming && (
            <button type="button" disabled={busy !== ''} onClick={() => setConfirming(true)}>
              Remove demo
            </button>
          )}
          {confirming && (
            <>
              <span>Move project {demo.projectKey} to the trash and delete its asks?</span>
              <button type="button" className="danger" onClick={removeDemo}>
                {busy === 'remove' ? 'Removing…' : 'Yes, remove'}
              </button>
              <button type="button" className="subtle" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </>
          )}
        </div>
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
      </section>

      <section aria-labelledby="asks-title">
        <h2 id="asks-title">Asks</h2>
        <div className="row">
          <label htmlFor="stale-days">Show an ask as No reply after</label>
          <input
            id="stale-days"
            type="number"
            min={1}
            max={30}
            step={1}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
          <span>days without an answer.</span>
          <button
            type="button"
            disabled={busy !== '' || days === String(view.settings.staleDays)}
            onClick={save}
          >
            {busy === 'save' ? 'Saving…' : 'Save'}
          </button>
        </div>
        <p className="muted">{sweepText(view.lastSweep, now)}</p>
        <div className="row">
          <button type="button" disabled={busy !== ''} onClick={checkNow}>
            {busy === 'check' ? 'Checking…' : 'Check asks now'}
          </button>
        </div>
      </section>

      <section aria-labelledby="privacy-title">
        <h2 id="privacy-title">Privacy</h2>
        <p className="lede">
          Seams stores Atlassian account IDs only: who asked, who was asked, each person's last team
          and short-lived page caches. It reports them to Atlassian once a week and erases a person
          when Atlassian says their account is closed.
        </p>
        <p className="muted">{reportText(view.privacy, now)}</p>
      </section>
    </main>
  );
}
