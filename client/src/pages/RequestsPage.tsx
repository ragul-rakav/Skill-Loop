import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, Search } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import type { LearningRequest, SkillItem } from '../types';

export function RequestsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [requests, setRequests] = useState<LearningRequest[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [urgency, setUrgency] = useState('All');
  const [statusFilter, setStatusFilter] = useState('open');
  const [q, setQ] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [skillId, setSkillId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetLevel, setTargetLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [preferredWindow, setPreferredWindow] = useState('');
  const [durationMins, setDurationMins] = useState(45);
  const [reqUrgency, setReqUrgency] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [accepting, setAccepting] = useState<LearningRequest | null>(null);
  const [acceptWhen, setAcceptWhen] = useState(() => {
    const d = new Date(Date.now() + 86_400_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [acceptError, setAcceptError] = useState('');

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams({ status: statusFilter });
    if (category !== 'All') params.set('category', category);
    if (urgency !== 'All') params.set('urgency', urgency);
    if (q.trim()) params.set('q', q.trim());

    Promise.all([
      api<{ requests: LearningRequest[] }>(`/requests?${params.toString()}`),
      api<{ skills: SkillItem[] }>('/skills'),
    ])
      .then(([reqRes, skRes]) => {
        setRequests(reqRes.requests);
        setSkills(skRes.skills);
        if (!skillId && skRes.skills[0]) setSkillId(skRes.skills[0].id);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, urgency, statusFilter, user?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await api('/requests', {
        method: 'POST',
        body: JSON.stringify({ skillId, title, description, targetLevel, preferredWindow, durationMins, urgency: reqUrgency }),
      });
      setTitle('');
      setDescription('');
      setPreferredWindow('');
      setShowCreate(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accepting) return;
    setAcceptError('');
    try {
      const res = await api<{ session: { id: string } }>(`/requests/${accepting.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({ scheduledAt: new Date(acceptWhen).toISOString(), durationMins: accepting.durationMins }),
      });
      setAccepting(null);
      navigate(`/sessions/${res.session.id}/room`);
    } catch (err) {
      setAcceptError((err as Error).message);
    }
  };

  const handleCancel = async (id: string) => {
    await api(`/requests/${id}`, { method: 'DELETE' });
    load();
  };

  const handleAdminRemove = async (id: string, reqTitle: string) => {
    if (!window.confirm(`Remove learning request "${reqTitle}"?`)) return;
    await api(`/admin/requests/${id}`, { method: 'DELETE' });
    load();
  };

  const categories = ['All', 'Programming', 'Data Analytics', 'Web Development', 'Design', 'Media', 'Communication', 'Leadership'];

  const expertRequests = requests.filter((r) => r.isExpertDomain);
  const otherRequests = requests.filter((r) => !r.isExpertDomain);
  const showGrouped = Boolean(user && user.role !== 'admin' && expertRequests.length > 0);

  const renderCard = (r: LearningRequest) => {
    const isMine = user?.id === r.requesterId;
    return (
      <article
        key={r.id}
        className={`edu-card relative flex flex-col p-5 ${
          r.isExpertDomain ? 'border-t-[3px] border-t-[#16A34A]' : ''
        }`}
      >
        {/* Top Green Dot indicator for skills in this student's teaching domain */}
        {r.isExpertDomain && (
          <div className="mb-2.5 flex items-center gap-2 text-[12px] font-semibold text-[#166534]">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#16A34A] ring-4 ring-[#16A34A]/15"
              title="This skill is in your teaching domain"
            />
            <span>Your domain · {r.expertLevel || 'Can teach'}</span>
          </div>
        )}
        {!r.isExpertDomain && r.isRelatedDomain && (
          <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--muted)]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#A3A3A3]" />
            <span>Related category</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <Link to={`/skills/${r.skillId}`} className="edu-badge edu-badge-brand no-underline">
            {r.skillName}
          </Link>
          <span className={`edu-badge ${r.urgency === 'High' ? 'edu-badge-danger' : 'edu-badge-neutral'}`}>
            {r.urgency}
          </span>
        </div>

        <h2 className="mt-3 font-display text-[18px] font-bold leading-[1.3] text-[var(--ink)]">
          {r.title}
        </h2>
        <p className="mt-2 line-clamp-3 text-[14px] leading-[1.55] text-[var(--ink-soft)]">
          {r.description}
        </p>

        <div className="mt-4 space-y-1 text-[13px] text-[var(--muted)]">
          <p>
            Posted by <strong className="text-[var(--ink)]">{r.requesterName}</strong> ({r.requesterDepartment})
          </p>
          <p className="inline-flex items-center gap-1">
            <Clock size={12} /> {r.preferredWindow} · {r.durationMins} min
          </p>
        </div>

        <div className="mt-auto mt-4 flex items-center gap-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          {user?.role === 'admin' ? (
            <button
              type="button"
              onClick={() => handleAdminRemove(r.id, r.title)}
              className="edu-btn-secondary min-h-[38px] flex-1 border-[var(--danger)]/40 text-[13px] text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              Remove request (Admin)
            </button>
          ) : (
            <>
              {r.status === 'open' && !isMine && (
                <button
                  type="button"
                  onClick={() => (user ? setAccepting(r) : navigate('/auth'))}
                  className="edu-btn-primary min-h-[38px] flex-1 text-[13px]"
                >
                  Offer to teach
                </button>
              )}
              {r.status === 'open' && isMine && (
                <button
                  type="button"
                  onClick={() => handleCancel(r.id)}
                  className="edu-btn-secondary min-h-[38px] flex-1 text-[13px] text-[var(--danger)]"
                >
                  Cancel request
                </button>
              )}
              {r.matchedSessionId && user && (
                <Link to={`/sessions/${r.matchedSessionId}/room`} className="edu-btn-secondary min-h-[38px] flex-1 text-[13px]">
                  View session
                </Link>
              )}
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Learning Requests
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            {user && user.role !== 'admin'
              ? 'Requests matching skills you can teach appear first with a green dot.'
              : 'Request help on a specific topic or claim a classmate’s request to schedule a session directly.'}
          </p>
        </div>

        {user && user.role !== 'admin' ? (
          <button type="button" onClick={() => setShowCreate((v) => !v)} className="edu-btn-primary self-start md:self-auto">
            {showCreate ? 'Close form' : '+ Post request'}
          </button>
        ) : user?.role === 'admin' ? (
          <span className="edu-badge edu-badge-neutral">Admin moderation view (read/remove only)</span>
        ) : (
          <Link to="/auth" className="edu-btn-primary">Sign in to post</Link>
        )}
      </div>

      {showCreate && user && user.role !== 'admin' && (
        <form onSubmit={handleCreate} className="edu-card mt-6 space-y-4 p-6 md:p-7">
          <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">Publish a learning request</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="edu-label" htmlFor="req-skill">Skill</label>
              <select id="req-skill" value={skillId} onChange={(e) => setSkillId(e.target.value)} className="edu-input">
                {skills.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
              </select>
            </div>
            <div>
              <label className="edu-label" htmlFor="req-window">Preferred window</label>
              <input id="req-window" type="text" required value={preferredWindow} onChange={(e) => setPreferredWindow(e.target.value)} className="edu-input" placeholder="Tue or Thu afternoon" />
            </div>
          </div>
          <div>
            <label className="edu-label" htmlFor="req-title">Topic title</label>
            <input id="req-title" type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="edu-input" placeholder="Untangle LEFT JOIN duplicate rows" />
          </div>
          <div>
            <label className="edu-label" htmlFor="req-desc">Context</label>
            <textarea id="req-desc" rows={3} required minLength={10} value={description} onChange={(e) => setDescription(e.target.value)} className="edu-input" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="edu-label" htmlFor="req-level">Level</label>
              <select id="req-level" value={targetLevel} onChange={(e) => setTargetLevel(e.target.value as typeof targetLevel)} className="edu-input">
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="edu-label" htmlFor="req-dur">Duration</label>
              <select id="req-dur" value={durationMins} onChange={(e) => setDurationMins(Number(e.target.value))} className="edu-input">
                <option value={30}>30 min</option>
                <option value={45}>45 min</option>
                <option value={60}>60 min</option>
              </select>
            </div>
            <div>
              <label className="edu-label" htmlFor="req-urg">Urgency</label>
              <select id="req-urg" value={reqUrgency} onChange={(e) => setReqUrgency(e.target.value as typeof reqUrgency)} className="edu-input">
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>
          {formError && <p className="text-[14px] text-[var(--danger)]">{formError}</p>}
          <button type="submit" disabled={submitting} className="edu-btn-primary">
            {submitting ? 'Publishing...' : 'Publish request'}
          </button>
        </form>
      )}

      <form
        onSubmit={(e) => { e.preventDefault(); load(); }}
        className="edu-card mt-6 grid grid-cols-1 gap-3 p-4 md:grid-cols-12 md:items-end"
      >
        <div className="md:col-span-4">
          <label className="edu-label" htmlFor="rq-q">Search</label>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input id="rq-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} className="edu-input pl-9" placeholder="Search requests..." />
          </div>
        </div>
        <div className="md:col-span-3">
          <label className="edu-label" htmlFor="rq-c">Category</label>
          <select id="rq-c" value={category} onChange={(e) => setCategory(e.target.value)} className="edu-input">
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="edu-label" htmlFor="rq-u">Urgency</label>
          <select id="rq-u" value={urgency} onChange={(e) => setUrgency(e.target.value)} className="edu-input">
            <option value="All">All</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="edu-label" htmlFor="rq-s">Status</label>
          <select id="rq-s" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="edu-input">
            <option value="open">Open</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="all">All</option>
          </select>
        </div>
        <div className="md:col-span-1">
          <button type="submit" className="edu-btn-secondary w-full">Go</button>
        </div>
      </form>

      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => <div key={n} className="h-52 animate-pulse rounded-xl bg-[var(--surface-muted)]" />)}
        </div>
      ) : requests.length === 0 ? (
        <div className="edu-card mt-6 p-10 text-center text-[var(--muted)]">
          No learning requests match those filters.
        </div>
      ) : showGrouped ? (
        <div className="mt-7 space-y-9">
          <section>
            <div className="mb-4 flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A] ring-4 ring-[#16A34A]/15" />
              <h2 className="font-display text-[19px] font-bold text-[var(--ink)]">
                Recommended for your expertise ({expertRequests.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {expertRequests.map(renderCard)}
            </div>
          </section>

          {otherRequests.length > 0 && (
            <section>
              <h2 className="mb-4 font-display text-[19px] font-bold text-[var(--ink-soft)]">
                Other learning requests ({otherRequests.length})
              </h2>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {otherRequests.map(renderCard)}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {requests.map(renderCard)}
        </div>
      )}

      {accepting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/60 p-4">
          <div className="edu-card w-full max-w-[460px] p-6 md:p-8">
            <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">Schedule: {accepting.title}</h2>
            <p className="mt-1 text-[14px] text-[var(--muted)]">Learner prefers: {accepting.preferredWindow}</p>
            <form onSubmit={handleAccept} className="mt-5 space-y-4">
              <div>
                <label className="edu-label" htmlFor="ac-when">Session date & time</label>
                <input id="ac-when" type="datetime-local" required value={acceptWhen} onChange={(e) => setAcceptWhen(e.target.value)} className="edu-input" />
              </div>
              {acceptError && <p className="text-[14px] text-[var(--danger)]">{acceptError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAccepting(null)} className="edu-btn-secondary">Cancel</button>
                <button type="submit" className="edu-btn-primary">Confirm session</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
