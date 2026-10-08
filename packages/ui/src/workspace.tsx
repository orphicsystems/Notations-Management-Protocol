import { useEffect, useState, type FormEvent } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import type {
  PublicKeyCredentialRequestOptionsJSON,
  PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import Papa from 'papaparse';
import { copy as t } from './copy/en';
import { apiRequest } from '../../net/src/index';
import type { MetricEnvelope } from '../../schema/src/index';
import { projectCsv, type CsvMapping } from '../../connectors/src/index';
import { lintCopy } from '../../copy-lint/src/index';
type Page =
  | 'overview'
  | 'decisions'
  | 'connectors'
  | 'reports'
  | 'drafts'
  | 'activity'
  | 'settings'
  | 'marketBrief';
type Item = {
  id: string;
  grade: number;
  title: string;
  description: string;
  status: string;
  inputs_json?: string;
};
type Connection = { id: string; display_label: string; status: string; kind: string };
type Draft = {
  id: string;
  subject: string | null;
  body: string;
  recipient_label: string;
  channel: string;
  status: string;
  approval_id?: string;
};
type Session = {
  roles: string[];
  tenant: { id: string; tier: string; timezone: string };
  stepUpAt: string | null;
};
const icons: Record<Page, string> = {
  overview: '◫',
  decisions: '≡',
  connectors: '⌁',
  reports: '▤',
  drafts: '↗',
  activity: '◷',
  settings: '⚙',
  marketBrief: '◈',
};
const sampleMetric: MetricEnvelope = {
  metric_id: 'revenue_collected',
  version: 1,
  value: 1842000,
  unit: 'currency',
  currency: 'CAD',
  status: 'OK',
  completeness: 1,
  source_coverage: 1,
  record_coverage: 1,
  as_of: '2026-10-08T14:30:00.000Z',
  evidence: 'OBSERVED',
  definition: t.moneyDefinition,
  reason: null,
};
const samples: Item[] = [
  {
    id: 'sample-1',
    grade: 4,
    title: t.sampleDecision1,
    description: t.sampleDecision1Body,
    status: 'open',
  },
  {
    id: 'sample-2',
    grade: 2,
    title: t.sampleDecision2,
    description: t.sampleDecision2Body,
    status: 'open',
  },
  {
    id: 'sample-3',
    grade: 3,
    title: t.sampleDecision3,
    description: t.sampleDecision3Body,
    status: 'open',
  },
];
const formatMoney = (n: number, currency = 'CAD') =>
  new Intl.NumberFormat('en-CA', { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    n / 100,
  );
function Status({ metric }: { metric: MetricEnvelope }) {
  return (
    <span className={'status status-' + metric.status.toLowerCase()}>
      <i />
      {t.status[metric.status]}
    </span>
  );
}
export function WorkspaceApp({ mode }: { mode: 'portal' | 'console' }) {
  const [session, setSession] = useState<Session | null>(null),
    [preview, setPreview] = useState(false),
    [page, setPage] = useState<Page>('overview'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [menu, setMenu] = useState(false),
    [invite, setInvite] = useState(''),
    [metrics, setMetrics] = useState<MetricEnvelope[]>([]),
    [items, setItems] = useState<Item[]>([]),
    [connections, setConnections] = useState<Connection[]>([]),
    [drafts, setDrafts] = useState<Draft[]>([]),
    [events, setEvents] = useState<{ action: string; occurred_at: string }[]>([]),
    [used, setUsed] = useState(0),
    [allowance, setAllowance] = useState(250),
    [selected, setSelected] = useState<Item | null>(null),
    [showDraft, setShowDraft] = useState(false),
    [releaseText, setReleaseText] = useState(''),
    [disclosed, setDisclosed] = useState(false);
  const prefix = mode === 'console' ? '/staff' : '/api';
  const money = metrics[0] ?? {
    ...sampleMetric,
    value: null,
    status: 'NO_DATA' as const,
    completeness: 0,
    source_coverage: 0,
    record_coverage: 0,
    as_of: null,
  };
  const canEdit =
    preview || !!session?.roles.some((r) => ['client_owner', 'operator', 'founder'].includes(r));
  const founder = mode === 'console' && (preview || session?.roles.includes('founder'));
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }
  async function load() {
    const s = await apiRequest<Session>(prefix + '/session');
    const [m, c, d, u] = await Promise.all([
      apiRequest<{ metrics: MetricEnvelope[] }>(prefix + '/metrics'),
      apiRequest<Connection[]>(prefix + '/connectors'),
      apiRequest<Item[]>(prefix + '/decisions'),
      apiRequest<{ used: number; allowance: number }>(prefix + '/usage'),
    ]);
    setMetrics(m.metrics);
    setConnections(c);
    setItems(d);
    setUsed(u.used);
    setAllowance(u.allowance);
    const consent = await apiRequest<{ withdrawn_at: string | null }[]>(prefix + '/consents');
    setDisclosed(consent.some((x) => !x.withdrawn_at));
    if (s.roles.some((r) => ['client_owner', 'operator', 'founder'].includes(r)))
      setDrafts(await apiRequest<Draft[]>(prefix + '/drafts'));
    setSession(s);
  }
  useEffect(() => {
    void apiRequest<Session>(prefix + '/session')
      .then(() => run(load))
      .catch(() => {});
  }, [prefix]);
  function startPreview() {
    setPreview(true);
    setError('');
    setMetrics([sampleMetric]);
    setItems(samples.map((i) => ({ ...i })));
    setConnections([
      { id: 'con_sample', display_label: t.sampleConnection, status: 'active', kind: 'csv' },
    ]);
    setUsed(68);
    setAllowance(250);
    setDisclosed(true);
  }
  function log(action: string) {
    setEvents((e) => [{ action, occurred_at: new Date().toISOString() }, ...e]);
    setNotice(preview ? t.previewAction : t.actionRecorded);
  }
  async function act(item: Item, action: string) {
    await run(async () => {
      if (!preview) await apiRequest(prefix + '/decisions/' + item.id + '/actions', { action });
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, status: action } : i)));
      log(action);
      setSelected(null);
    });
  }
  async function draftAction(d: Draft, action: 'submit' | 'approve' | 'release') {
    await run(async () => {
      if (preview) {
        if (action === 'submit' && lintCopy((d.subject ?? '') + ' ' + d.body).length)
          throw new Error('COPY_LINT_FAILED');
        setDrafts((rows) =>
          rows.map((row) =>
            row.id === d.id
              ? {
                  ...row,
                  status:
                    action === 'submit'
                      ? 'awaiting_founder'
                      : action === 'approve'
                        ? 'approved'
                        : 'released_manual',
                }
              : row,
          ),
        );
        if (action === 'release') setReleaseText(d.body);
        log('draft.' + action);
        return;
      }
      if (action === 'submit') await apiRequest(prefix + '/drafts/' + d.id + '/submit', {});
      if (action === 'approve')
        await apiRequest('/staff/approvals/' + d.approval_id + '/decide', { decision: 'approved' });
      if (action === 'release') {
        const result = await apiRequest<{ text: { body: string } }>(
          '/staff/drafts/' + d.id + '/release',
          {},
        );
        setReleaseText(result.text.body);
      }
      await load();
    });
  }
  function navigate(p: Page) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setPage(p);
    setMenu(false);
    setNotice('');
    if (p === 'activity' && !preview)
      void run(async () => setEvents(await apiRequest(prefix + '/audit')));
  }
  if (!session && !preview)
    return (
      <div className="welcome">
        <div className="welcome-art">
          <a className="brand">
            <b>{t.monogram}</b>
            <span>{t.brand}</span>
          </a>
          <div className="welcome-statement">
            <span className="eyebrow">{t.portal}</span>
            <h1>{t.tagline}</h1>
            <div className="line-art">
              <span />
              <span />
              <span />
              <span />
            </div>
          </div>
          <p>{t.modelOff}</p>
        </div>
        <main className="login">
          <div>
            <span className="eyebrow">{mode === 'console' ? t.console : t.portal}</span>
            <h2>{t.login}</h2>
            <p>{t.loginBody}</p>
            {error && (
              <div role="alert" className="alert">
                {error}
              </div>
            )}
            <button
              className="button primary wide"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const options = await apiRequest<PublicKeyCredentialRequestOptionsJSON>(
                    '/api/auth/passkey/login/options',
                    {},
                  );
                  const response = await startAuthentication({ optionsJSON: options });
                  await apiRequest('/api/auth/passkey/login/verify', response);
                  await load();
                })
              }
            >
              {busy ? t.signingIn : t.signIn}
              <span>↗</span>
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  const options = await apiRequest<PublicKeyCredentialCreationOptionsJSON>(
                    '/api/auth/invite/redeem',
                    { code: invite },
                  );
                  const response = await startRegistration({ optionsJSON: options });
                  await apiRequest('/api/auth/passkey/register/verify', response);
                  setNotice(t.signIn);
                });
              }}
            >
              <label>
                {t.inviteCode}
                <input
                  value={invite}
                  onChange={(e) => setInvite(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <button className="button wide" disabled={busy || !invite}>
                {t.redeem}
              </button>
            </form>
            {notice && <p role="status">{notice}</p>}
            <button className="text-button preview-link" onClick={startPreview}>
              {t.enterPreview} <span>→</span>
            </button>
          </div>
        </main>
      </div>
    );
  return (
    <div className={'workspace ' + (menu ? 'menu-open' : '')}>
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate('overview');
          }}
        >
          <b>{t.monogram}</b>
          <span>
            Hushline<span className="brand-sub">Management</span>
          </span>
        </a>
        <div className="workspace-picker">
          <span className="workspace-mark">A</span>
          <div>
            {preview ? t.workspaceLabel : t.portal}
            <small>{mode === 'console' ? t.founder : t.portal}</small>
          </div>
          <span>⌄</span>
        </div>
        <nav aria-label={t.navigation}>
          {(
            [
              'overview',
              'decisions',
              'connectors',
              'reports',
              'drafts',
              'marketBrief',
              'activity',
            ] as Page[]
          ).map((p) => (
            <button key={p} className={page === p ? 'active' : ''} onClick={() => navigate(p)}>
              <span className="nav-icon">{icons[p]}</span>
              {t[p]}
              {p === 'decisions' && items.filter((i) => i.status === 'open').length > 0 && (
                <em>{items.filter((i) => i.status === 'open').length}</em>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="usage-mini">
            <div>
              {t.credits}
              <span>
                {used} / {allowance}
              </span>
            </div>
            <progress value={used} max={allowance} />
            <small>
              {Math.max(0, allowance - used)} {t.remaining}
            </small>
          </div>
          <button onClick={() => navigate('settings')}>
            <span className="avatar">A</span>
            <span>
              {t.settings}
              <small>{preview ? 'Operator' : session?.tenant.tier}</small>
            </span>
            <span>↗</span>
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button className="menu-toggle" onClick={() => setMenu(!menu)} aria-label={t.menu}>
            ☰
          </button>
          <div>
            {mode === 'console' ? t.console : t.portal}
            <span className="breadcrumb"> / {t[page]}</span>
          </div>
          <div className="topbar-right">
            <span className="environment">
              <i />
              {preview ? t.preview : t.live}
            </span>
            <button
              className="avatar"
              aria-label={preview ? t.exitPreview : t.signedOut}
              onClick={() => {
                if (preview) {
                  setPreview(false);
                  setSession(null);
                } else
                  void run(async () => {
                    await apiRequest('/api/auth/logout', {});
                    setSession(null);
                  });
              }}
            >
              A
            </button>
          </div>
        </header>
        <main className="content">
          {preview && (
            <div className="preview-banner">
              <span>◈</span>
              {t.previewNote}
            </div>
          )}
          {error && (
            <div className="alert" role="alert">
              {error}
              <button onClick={() => setError('')} aria-label={t.close}>
                ×
              </button>
            </div>
          )}
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          {page === 'overview' && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">{t.overview}</span>
                  <h1>{t.greeting}</h1>
                  <p>{t.subtitle}</p>
                </div>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => (preview ? setNotice(t.fresh) : void run(load))}
                >
                  ↻ {t.refresh}
                </button>
              </div>
              <div className="dashboard-grid">
                <section className="money-card">
                  <div className="card-top">
                    <span className="eyebrow">{t.moneyTitle}</span>
                    <span className="period-pill">{t.period} ⌄</span>
                  </div>
                  <div className="money-label">
                    {t.revenue}
                    <span>↗</span>
                  </div>
                  <div className={'money-value ' + (money.status === 'STALE' ? 'stale' : '')}>
                    {money.value === null ? '—' : formatMoney(money.value, money.currency ?? 'CAD')}
                  </div>
                  <p>{money.value === null ? t.withheld : money.definition}</p>
                  <div className="sparkline" aria-hidden="true">
                    <svg viewBox="0 0 600 100" preserveAspectRatio="none">
                      <path
                        d="M0,93 L45,90 L90,75 L135,81 L180,61 L225,65 L270,43 L315,54 L360,30 L405,36 L450,18 L495,26 L540,9 L600,3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    </svg>
                    {!preview && (
                      <div className="chart-empty">
                        {money.value === null ? t.noData : t.noHistory}
                      </div>
                    )}
                  </div>
                  <div className="money-footer">
                    <Status metric={money} />
                    <small>
                      {t.asOf}{' '}
                      {money.as_of
                        ? new Date(money.as_of).toLocaleString('en-CA', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : '—'}
                    </small>
                  </div>
                </section>
                <section className="quality-card">
                  <span className="eyebrow">{t.completeness}</span>
                  <div className="completion-ring">
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                      <circle cx="60" cy="60" r="51" />
                      <circle
                        className="filled"
                        cx="60"
                        cy="60"
                        r="51"
                        strokeDasharray={money.completeness * 320.4 + ' 320.4'}
                      />
                    </svg>
                    <strong>
                      {Math.round(money.completeness * 100)}
                      <small>%</small>
                    </strong>
                  </div>
                  <div className="coverage-row">
                    <span>{t.source}</span>
                    <b>{Math.round(money.source_coverage * 100)}%</b>
                  </div>
                  <div className="coverage-row">
                    <span>{t.record}</span>
                    <b>{Math.round(money.record_coverage * 100)}%</b>
                  </div>
                  <p>{t.qualityBody}</p>
                </section>
              </div>
              <section className="panel next-panel">
                <div className="section-heading">
                  <div>
                    <h2>{t.next}</h2>
                    <p>{t.queueBody}</p>
                  </div>
                  <button className="text-button" onClick={() => navigate('decisions')}>
                    {t.allDecisions} →
                  </button>
                </div>
                <DecisionList
                  items={items.filter((i) => i.status === 'open')}
                  onSelect={setSelected}
                />
              </section>
              <div className="bottom-grid">
                <section className="panel">
                  <span className="eyebrow">{t.connectors}</span>
                  <h3>
                    {connections.length} {t.connected.toLowerCase()}
                  </h3>
                  {connections.map((c) => (
                    <div key={c.id} className="connection-summary">
                      <span className="source-icon">▤</span>
                      <span>
                        {c.display_label}
                        <small>CSV</small>
                      </span>
                      <span className="dot" />
                    </div>
                  ))}
                  <button className="text-button" onClick={() => navigate('connectors')}>
                    {t.connectors} →
                  </button>
                </section>
                <section className="panel quiet-card">
                  <span className="small-symbol">◌</span>
                  <div>
                    <h3>{t.qualityTitle}</h3>
                    <p>{t.qualityBody}</p>
                  </div>
                </section>
              </div>
            </>
          )}
          {page === 'decisions' && (
            <>
              <PageHeading title={t.next} description={t.queueBody} />
              <div className="grade-legend">
                {[5, 4, 3, 2, 1].map((n) => (
                  <span key={n}>
                    <b className={'grade grade-' + n}>{n}</b>
                    {t.grades[n as keyof typeof t.grades]}
                  </span>
                ))}
              </div>
              <section className="panel">
                <DecisionList items={items} onSelect={setSelected} />
              </section>
            </>
          )}
          {page === 'connectors' && (
            <>
              <PageHeading title={t.connectionsTitle} description={t.connectionsBody} />
              {!disclosed ? (
                <section className="panel disclosure">
                  <h2>{t.disclosureTitle}</h2>
                  <p>{t.disclosure}</p>
                  <button
                    className="button primary"
                    disabled={busy || !canEdit}
                    onClick={() =>
                      void run(async () => {
                        await apiRequest(prefix + '/consents', {
                          purpose: 'data_location_disclosure',
                          accepted: true,
                        });
                        setDisclosed(true);
                      })
                    }
                  >
                    {t.acceptDisclosure}
                  </button>
                </section>
              ) : (
                <>
                  <div className="connection-cards">
                    {connections.map((c) => (
                      <article className="panel" key={c.id}>
                        <span className="source-icon">▤</span>
                        <h3>{c.display_label}</h3>
                        <span className="status status-ok">
                          <i />
                          {c.status}
                        </span>
                        <p>CSV · {t.connectionsBody}</p>
                      </article>
                    ))}
                    {canEdit && (
                      <button
                        className="panel add-card"
                        onClick={() =>
                          void run(async () => {
                            const label = t.sampleConnection + ' ' + (connections.length + 1);
                            const result = preview
                              ? { id: 'sample-' + Date.now() }
                              : await apiRequest<{ id: string }>(prefix + '/connectors/csv', {
                                  label,
                                });
                            setConnections((cs) => [
                              ...cs,
                              {
                                id: result.id,
                                display_label: label,
                                kind: 'csv',
                                status: 'active',
                              },
                            ]);
                          })
                        }
                      >
                        ＋<span>{t.addConnection}</span>
                      </button>
                    )}
                  </div>
                  {canEdit && connections.length > 0 && (
                    <CsvImporter
                      connections={connections}
                      preview={preview}
                      prefix={prefix}
                      onDone={(msg) => {
                        setNotice(msg);
                        if (!preview) void run(load);
                      }}
                    />
                  )}
                </>
              )}
            </>
          )}
          {page === 'drafts' && (
            <>
              <PageHeading title={t.draftsTitle} description={t.draftsBody} />
              {canEdit && (
                <button className="button primary" onClick={() => setShowDraft(true)}>
                  ＋ {t.newDraft}
                </button>
              )}
              <div className="draft-list">
                {!drafts.length && <Empty title={t.noDrafts} body={t.draftsBody} />}{' '}
                {drafts.map((d) => (
                  <article key={d.id} className="panel draft-card">
                    <div>
                      <span className="eyebrow">{d.status.replaceAll('_', ' ')}</span>
                      <h3>{d.subject || t.draft}</h3>
                      <p className="draft-body">{d.body}</p>
                      <small>{d.recipient_label}</small>
                    </div>
                    <div className="draft-actions">
                      {d.status === 'draft' && (
                        <button
                          className="button"
                          onClick={() => void draftAction(d, 'submit')}
                          disabled={busy}
                        >
                          {t.submit}
                        </button>
                      )}
                      {founder && d.status === 'awaiting_founder' && (
                        <button
                          className="button primary"
                          onClick={() => void draftAction(d, 'approve')}
                          disabled={busy}
                        >
                          {preview ? t.previewApprove : t.approve}
                        </button>
                      )}
                      {founder && ['approved', 'awaiting_founder'].includes(d.status) && (
                        <button
                          className="button"
                          onClick={() => void draftAction(d, 'release')}
                          disabled={busy || (preview && d.status !== 'approved')}
                        >
                          {preview ? t.previewRelease : t.release}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
          {page === 'reports' && (
            <>
              <PageHeading title={t.reportsTitle} description={t.reportsBody} />
              {preview ? (
                <article className="panel report">
                  <span className="eyebrow">
                    {t.sampleReport} · {t.preview}
                  </span>
                  <h2>{t.sampleReport}</h2>
                  <h3>01 / {t.operationsMap}</h3>
                  <p>{t.sampleStep}</p>
                  <h3>02 / {t.leakList}</h3>
                  <p>{t.sampleLeak}</p>
                  <span className="status">UNVERIFIED</span>
                  <h3>03 / {t.plan}</h3>
                  <p>{t.samplePlan}</p>
                  <footer>{t.reportFooter}</footer>
                </article>
              ) : (
                <Empty title={t.reportEmpty} body={t.reportEmptyBody} />
              )}
            </>
          )}
          {page === 'activity' && (
            <>
              <PageHeading title={t.activityTitle} description={t.activityBody} />
              <section className="panel">
                {events.length ? (
                  events.map((e, i) => (
                    <div className="event" key={i}>
                      <span className="event-dot" />
                      <b>{e.action}</b>
                      <time>{new Date(e.occurred_at).toLocaleString()}</time>
                    </div>
                  ))
                ) : (
                  <Empty title={t.noActivity} body={t.activityBody} />
                )}
              </section>
            </>
          )}
          {page === 'marketBrief' && (
            <>
              <PageHeading title={t.marketBrief} description={t.briefLabel} />
              <Empty title={t.briefEmpty} body={t.modelOff} />
            </>
          )}
          {page === 'settings' && (
            <>
              <PageHeading title={t.settings} description={t.tagline} />
              <div className="bottom-grid">
                <section className="panel">
                  <span className="eyebrow">{t.credits}</span>
                  <h2>
                    {used} / {allowance}
                  </h2>
                  <progress value={used} max={allowance} />
                  <p>{t.creditsBody}</p>
                </section>
                <section className="panel">
                  <h2>{t.privacy}</h2>
                  <p>{t.dataRequest}</p>
                  <span className="status">{t.pending}</span>
                  <p>{t.modelOff}</p>
                </section>
              </div>
            </>
          )}
          <footer className="workspace-footer">
            <span>{t.brand}</span>
            <span>{t.tagline}</span>
          </footer>
        </main>
      </div>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={selected.title}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setSelected(null)} aria-label={t.close}>
              ×
            </button>
            <span className={'grade grade-' + selected.grade}>{selected.grade}</span>
            <h2>{selected.title}</h2>
            <p>{selected.description}</p>
            <h3>{t.howGraded}</h3>
            <p>{t.rules}: grades@1</p>
            {selected.inputs_json && <pre>{selected.inputs_json}</pre>}
            <p>{t.reviewLine}</p>
            {canEdit && selected.status === 'open' && (
              <div className="modal-actions">
                <button className="button" onClick={() => void act(selected, 'dismissed')}>
                  {t.dismiss}
                </button>
                <button className="button primary" onClick={() => void act(selected, 'acted')}>
                  {t.act}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
      {showDraft && (
        <DraftEditor
          onClose={() => setShowDraft(false)}
          onSave={async (data) => {
            await run(async () => {
              const response = preview
                ? { id: 'draft-' + Date.now() }
                : await apiRequest<{ id: string }>(prefix + '/drafts', data);
              setDrafts((ds) => [{ ...data, id: response.id, status: 'draft' }, ...ds]);
              setShowDraft(false);
              log('draft.created');
            });
          }}
        />
      )}
      {releaseText && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={t.released}>
            <button className="modal-close" aria-label={t.close} onClick={() => setReleaseText('')}>
              ×
            </button>
            <h2>{t.released}</h2>
            <p>{t.notSent}</p>
            <textarea readOnly value={releaseText} />
          </section>
        </div>
      )}
    </div>
  );
}
function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </div>
  );
}
function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <span>◌</span>
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  );
}
function DecisionList({ items, onSelect }: { items: Item[]; onSelect: (i: Item) => void }) {
  return items.length ? (
    <div className="decision-list">
      {items.map((i) => (
        <button className="decision-row" key={i.id} onClick={() => onSelect(i)}>
          <b className={'grade grade-' + i.grade}>{i.grade}</b>
          <span>
            <strong>{i.title || t.grades[i.grade as keyof typeof t.grades]}</strong>
            <small>{i.description || t.reviewLine}</small>
          </span>
          <em>{i.status === 'open' ? t.grades[i.grade as keyof typeof t.grades] : i.status}</em>
          <span className="arrow">↗</span>
        </button>
      ))}
    </div>
  ) : (
    <Empty title={t.queueEmpty} body={t.queueEmptyBody} />
  );
}
function DraftEditor({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (d: {
    channel: string;
    subject: string;
    body: string;
    recipient_label: string;
    template_version_hash: null;
  }) => Promise<void>;
}) {
  const [subject, setSubject] = useState(''),
    [body, setBody] = useState(''),
    [recipient, setRecipient] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onSave({
      channel: 'portal_message',
      subject,
      body,
      recipient_label: recipient,
      template_version_hash: null,
    });
    setBusy(false);
  }
  return (
    <div className="modal-backdrop">
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={t.newDraft}
        onSubmit={(e) => void submit(e)}
      >
        <button type="button" className="modal-close" aria-label={t.close} onClick={onClose}>
          ×
        </button>
        <h2>{t.newDraft}</h2>
        <label>
          {t.recipient}
          <input
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            required
            maxLength={120}
          />
        </label>
        <label>
          {t.subject}
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} />
        </label>
        <label>
          {t.body}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            maxLength={20000}
          />
        </label>
        <button className="button primary" disabled={busy}>
          {t.saveDraft}
        </button>
      </form>
    </div>
  );
}
function CsvImporter({
  connections,
  preview,
  prefix,
  onDone,
}: {
  connections: Connection[];
  preview: boolean;
  prefix: string;
  onDone: (m: string) => void;
}) {
  const [csv, setCsv] = useState(''),
    [headers, setHeaders] = useState<string[]>([]),
    [columns, setColumns] = useState<Record<string, string>>({}),
    [count, setCount] = useState(0),
    [connector, setConnector] = useState(connections[0]?.id ?? ''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const allowed = [
    'source_record_id',
    'origin_id',
    'occurred_at',
    'amount_minor',
    'currency',
    'status',
  ];
  let projected: ReturnType<typeof projectCsv> | null = null;
  const mapping: CsvMapping = {
    recordType: 'payment',
    columns: columns as CsvMapping['columns'],
    currency: 'CAD',
    declaredCount: count,
  };
  if (csv)
    try {
      projected = projectCsv(csv, mapping, 'hushline');
    } catch {
      /* Import validates again and displays the error on submission. */
    }
  async function importFile() {
    setBusy(true);
    setError('');
    try {
      const result = preview
        ? projectCsv(csv, mapping, 'hushline')
        : await apiRequest<{ received: number; quarantined: number }>(
            prefix + '/connectors/csv/upload',
            { connectorId: connector, csv, mapping },
          );
      onDone(
        t.importComplete +
          ' ' +
          JSON.stringify(
            'rows' in result
              ? { received: result.rows.length, quarantined: result.quarantine.length }
              : result,
          ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel importer">
      <h2>{t.importCsv}</h2>
      <p>{t.mapHelp}</p>
      <div className="form-grid">
        <label>
          {t.connectors}
          <select value={connector} onChange={(e) => setConnector(e.target.value)}>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.display_label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.file}
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 10 * 1024 * 1024) {
                setError('UPLOAD_TOO_LARGE');
                return;
              }
              void file.text().then((text) => {
                setCsv(text);
                const parsed = Papa.parse(text, { header: true, skipEmptyLines: 'greedy' });
                const fields = parsed.meta.fields ?? [];
                setHeaders(fields);
                setCount(parsed.data.length);
                setColumns(
                  Object.fromEntries(fields.filter((f) => allowed.includes(f)).map((f) => [f, f])),
                );
              });
            }}
          />
        </label>
        <label>
          {t.declared}
          <input
            type="number"
            min="0"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
      </div>
      {headers.length > 0 && (
        <>
          <h3>{t.mapping}</h3>
          <div className="mapping-grid">
            {headers.map((h) => (
              <label key={h}>
                {h}
                <select
                  value={columns[h] ?? ''}
                  onChange={(e) =>
                    setColumns((v) => {
                      const next = { ...v };
                      if (e.target.value) next[h] = e.target.value;
                      else delete next[h];
                      return next;
                    })
                  }
                >
                  <option value="">—</option>
                  {allowed.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <h3>{t.projected}</h3>
          <pre>{JSON.stringify(projected?.rows.slice(0, 5) ?? [], null, 2)}</pre>
        </>
      )}
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <button className="button primary" disabled={!csv || busy} onClick={() => void importFile()}>
        {busy ? t.importing : t.upload}
      </button>
    </section>
  );
}
