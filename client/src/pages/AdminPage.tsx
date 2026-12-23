import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ShieldCheck, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { formatDuration } from '../types';

interface AdminReport {
  id: string;
  sessionId: string;
  sessionTitle: string;
  skillName: string;
  actualDurationSeconds: number;
  realTopicCount: number;
  creditHold: boolean;
  creditsAwarded: number;
  creditsRevoked: number;
  reporterName: string;
  reportedName: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  adminNote: string;
}

interface AdminOverview {
  kpis: {
    totalUsers: number;
    suspendedUsers: number;
    openReports: number;
    resolvedReports: number;
    heldSessions: number;
    completedSessions: number;
  };
  reports: AdminReport[];
  suspiciousSessions: Array<{
    id: string;
    title: string;
    actual_duration_seconds: number;
    credit_hold: number;
    skill_name: string;
    teacher_name: string;
    learner_name: string;
    real_topic_count: number;
  }>;
  allRequests: Array<{ id: string; title: string; status: string; urgency: string; skill_name: string; requester_name: string }>;
  allSessions: Array<{ id: string; title: string; status: string; is_sample: number; credit_hold: number; skill_name: string; teacher_name: string; learner_name: string }>;
}

const REASON_LABELS: Record<string, string> = {
  no_teaching: 'No teaching / stayed on Intro',
  no_show: 'Teacher no-show',
  fake_session: 'Fake session / credit farming',
  inappropriate: 'Inappropriate conduct',
  spam_harassment: 'Spam or harassment',
};

export function AdminPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<'reports' | 'content' | 'watch'>('reports');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [resolving, setResolving] = useState<AdminReport | null>(null);
  const [resStatus, setResStatus] = useState<'resolved' | 'dismissed'>('resolved');
  const [resNote, setResNote] = useState('');
  const [revokeCredits, setRevokeCredits] = useState(true);
  const [suspendTarget, setSuspendTarget] = useState(false);

  const load = () => {
    setLoading(true);
    api<AdminOverview>('/admin/overview')
      .then(setData)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  if (user?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-16">
        <div className="edu-card p-8 text-center">
          <ShieldCheck size={32} className="mx-auto text-[var(--brand)]" />
          <h1 className="mt-3 font-display text-[22px] font-bold">Admin access required</h1>
        </div>
      </div>
    );
  }

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    try {
      const res = await api<{ creditsRevoked: number; creditsRefunded: number }>(`/admin/reports/${resolving.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          status: resStatus,
          adminNote: resNote,
          revokeTeacherCredits: resStatus === 'resolved' && revokeCredits,
          suspendReportedUser: resStatus === 'resolved' && suspendTarget,
        }),
      });
      setResolving(null);
      setResNote('');
      setNotice(
        resStatus === 'resolved'
          ? `Report resolved.${res.creditsRevoked > 0 ? ` Revoked ${res.creditsRevoked.toFixed(1)} cr.` : ''}`
          : `Report dismissed.${res.creditsRefunded > 0 ? ` Refunded ${res.creditsRefunded.toFixed(1)} cr escrow.` : ' Hold lifted.'}`
      );
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const removeRequest = async (id: string, title: string) => {
    if (!window.confirm(`Remove learning request "${title}"?`)) return;
    await api(`/admin/requests/${id}`, { method: 'DELETE' });
    setNotice(`Removed request "${title}".`);
    load();
  };

  const removeSession = async (id: string, title: string) => {
    if (!window.confirm(`Remove session "${title}"?`)) return;
    await api(`/admin/sessions/${id}`, { method: 'DELETE' });
    setNotice(`Removed session "${title}".`);
    load();
  };

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="edu-badge edu-badge-brand"><ShieldCheck size={13} /> Moderation Only · Read-only Explorer</span>
          <h1 className="mt-2 font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Moderation Console
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            Review reported sessions, manage credit escrow & clawbacks, and remove unwanted requests or sessions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/users" className="edu-btn-primary">
            <Users size={15} /> User Management ({data?.kpis.totalUsers ?? 0})
          </Link>
          <Link to="/explore" className="edu-btn-secondary">Explore catalog</Link>
        </div>
      </div>

      {notice && <div className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-[14px] font-medium text-[var(--success)]">{notice}</div>}
      {error && <div className="rounded-lg bg-[var(--danger-soft)] px-4 py-3 text-[14px] font-medium text-[var(--danger)]">{error}</div>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="edu-card p-4"><p className="text-[12px] font-semibold text-[var(--muted)]">Open reports</p><p className="font-mono-num mt-1 text-[26px] font-bold text-[var(--danger)]">{data?.kpis.openReports ?? 0}</p></div>
        <div className="edu-card p-4"><p className="text-[12px] font-semibold text-[var(--muted)]">Credits held</p><p className="font-mono-num mt-1 text-[26px] font-bold text-[var(--amber)]">{data?.kpis.heldSessions ?? 0}</p></div>
        <div className="edu-card p-4"><p className="text-[12px] font-semibold text-[var(--muted)]">Unwanted watch</p><p className="font-mono-num mt-1 text-[26px] font-bold text-[var(--ink)]">{data?.suspiciousSessions.length ?? 0}</p></div>
        <div className="edu-card p-4"><p className="text-[12px] font-semibold text-[var(--muted)]">Resolved</p><p className="font-mono-num mt-1 text-[26px] font-bold text-[var(--success)]">{data?.kpis.resolvedReports ?? 0}</p></div>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-lg bg-[var(--surface-muted)] p-1 w-fit">
        {([
          ['reports', `Reported issues (${data?.reports.length || 0})`],
          ['content', `Manage content (${(data?.allRequests.length || 0) + (data?.allSessions.length || 0)})`],
          ['watch', `Suspicious activity (${data?.suspiciousSessions.length || 0})`],
        ] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)} className={`cursor-pointer rounded-md px-4 py-2 text-[14px] font-semibold ${tab === key ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'}`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      ) : tab === 'reports' ? (
        <div className="space-y-4">
          {(data?.reports || []).length === 0 ? (
            <div className="edu-card p-8 text-center text-[var(--muted)]">No reported issues.</div>
          ) : data!.reports.map((r) => (
            <article key={r.id} className="edu-card p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`edu-badge ${r.status === 'open' ? 'edu-badge-danger' : r.status === 'resolved' ? 'edu-badge-success' : 'edu-badge-neutral'} capitalize`}>{r.status}</span>
                    <span className="edu-badge edu-badge-amber">{REASON_LABELS[r.reason] || r.reason}</span>
                    {r.creditHold && <span className="edu-badge edu-badge-danger">Credits reduced / held</span>}
                  </div>
                  <h2 className="font-display text-[18px] font-bold">{r.sessionTitle} ({r.skillName})</h2>
                  <p className="max-w-[72ch] text-[14px] text-[var(--ink-soft)]">“{r.details}”</p>
                  <p className="text-[13px] text-[var(--muted)]">
                    By <strong>{r.reporterName}</strong> vs <strong>{r.reportedName}</strong> ·{' '}
                    <span className="font-mono-num">{formatDuration(r.actualDurationSeconds)}</span> · <strong>{r.realTopicCount}</strong> real topics
                  </p>
                  {r.adminNote && <p className="rounded-md bg-[var(--bg)] px-3 py-1.5 text-[13px]"><strong>Note:</strong> {r.adminNote}</p>}
                </div>
                {(r.status === 'open' || r.status === 'reviewing') && (
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => { setResolving(r); setResStatus('resolved'); setRevokeCredits(true); setSuspendTarget(false); }} className="edu-btn-primary min-h-[36px] text-[13px]">
                      <CheckCircle2 size={14} /> Resolve
                    </button>
                    <button type="button" onClick={() => { setResolving(r); setResStatus('dismissed'); setRevokeCredits(false); setSuspendTarget(false); }} className="edu-btn-secondary min-h-[36px] text-[13px]">
                      Dismiss & refund
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : tab === 'content' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="edu-card p-5">
            <h2 className="font-display text-[18px] font-bold">Learning Requests ({data?.allRequests.length || 0})</h2>
            <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
              {(data?.allRequests || []).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-3 text-[13px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--ink)]">{r.title}</p>
                    <p className="text-[var(--muted)]">{r.skill_name} · {r.requester_name} · {r.status}</p>
                  </div>
                  <button type="button" onClick={() => removeRequest(r.id, r.title)} className="edu-btn-secondary min-h-[32px] shrink-0 border-[var(--danger)]/40 px-2.5 text-[12px] text-[var(--danger)]">
                    <Trash2 size={13} /> Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="edu-card p-5">
            <h2 className="font-display text-[18px] font-bold">Sessions ({data?.allSessions.length || 0})</h2>
            <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
              {(data?.allSessions || []).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-[13px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--ink)]">{s.title}</p>
                    <p className="text-[var(--muted)]">{s.skill_name} · {s.teacher_name} → {s.learner_name} · {s.status}</p>
                  </div>
                  <button type="button" onClick={() => removeSession(s.id, s.title)} className="edu-btn-secondary min-h-[32px] shrink-0 border-[var(--danger)]/40 px-2.5 text-[12px] text-[var(--danger)]">
                    <Trash2 size={13} /> Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <div className="space-y-3">
          {(data?.suspiciousSessions || []).length === 0 ? (
            <div className="edu-card p-8 text-center text-[var(--muted)]">No suspicious sessions flagged.</div>
          ) : data!.suspiciousSessions.map((s) => (
            <div key={s.id} className="edu-card flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="text-[var(--amber)]" />
                  <span className="font-semibold">{s.title}</span>
                  {s.real_topic_count === 0 && <span className="edu-badge edu-badge-danger">0 real topics</span>}
                  {s.credit_hold === 1 && <span className="edu-badge edu-badge-amber">Credit hold</span>}
                </div>
                <p className="mt-1 text-[13px] text-[var(--muted)]">{s.teacher_name} → {s.learner_name} · {s.skill_name} · {formatDuration(s.actual_duration_seconds)}</p>
              </div>
              <button type="button" onClick={() => removeSession(s.id, s.title)} className="edu-btn-secondary min-h-[34px] border-[var(--danger)]/40 text-[12px] text-[var(--danger)]">
                <Trash2 size={13} /> Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {resolving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/60 p-4">
          <div className="edu-card w-full max-w-[480px] p-6">
            <h2 className="font-display text-[20px] font-bold">{resStatus === 'resolved' ? 'Resolve report' : 'Dismiss & refund escrow'}</h2>
            <p className="mt-1 text-[13px] text-[var(--muted)]">{resolving.sessionTitle}</p>
            <form onSubmit={handleResolve} className="mt-4 space-y-4">
              <textarea rows={3} required value={resNote} onChange={(e) => setResNote(e.target.value)} className="edu-input" placeholder="Decision note..." />
              {resStatus === 'resolved' && (
                <div className="space-y-2 text-[14px]">
                  <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={revokeCredits} onChange={(e) => setRevokeCredits(e.target.checked)} className="accent-[var(--brand)]" /> Keep credits deducted / claw back</label>
                  <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={suspendTarget} onChange={(e) => setSuspendTarget(e.target.checked)} className="accent-[var(--danger)]" /> Suspend reported account</label>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResolving(null)} className="edu-btn-secondary">Cancel</button>
                <button type="submit" className="edu-btn-primary">Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
