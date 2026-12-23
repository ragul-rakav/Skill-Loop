import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Flag, LayoutGrid, List, Search, Star, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { SessionCard } from '../components/SessionCard';
import { formatDuration, type CatalogSession, type PeerSession } from '../types';

const REPORT_REASONS = [
  { value: 'no_teaching', label: 'No teaching / stayed on Intro without covering the skill' },
  { value: 'no_show', label: 'Teacher did not show up or left immediately' },
  { value: 'fake_session', label: 'Fake session or credit farming attempt' },
  { value: 'inappropriate', label: 'Inappropriate or unprofessional conduct' },
  { value: 'spam_harassment', label: 'Spam or harassment' },
] as const;

export function SessionsPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [mySessions, setMySessions] = useState<PeerSession[]>([]);
  const [discoverSessions, setDiscoverSessions] = useState<CatalogSession[]>([]);
  const [preferredSkills, setPreferredSkills] = useState<string[]>([]);
  const [tab, setTab] = useState<'for_you' | 'upcoming' | 'completed' | 'cancelled'>('for_you');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [timelineSession, setTimelineSession] = useState<PeerSession | null>(null);

  // Feedback modal
  const [ratingTarget, setRatingTarget] = useState<PeerSession | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [fbError, setFbError] = useState('');
  const [notice, setNotice] = useState('');

  // Report modal (anti-abuse validated)
  const [reportTarget, setReportTarget] = useState<PeerSession | null>(null);
  const [reportReason, setReportReason] = useState<typeof REPORT_REASONS[number]['value']>('no_teaching');
  const [reportDetails, setReportDetails] = useState('');
  const [reportConfirmed, setReportConfirmed] = useState(false);
  const [reportError, setReportError] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([
      api<{ sessions: PeerSession[] }>('/sessions'),
      api<{ preferredSkills: string[]; sessions: CatalogSession[] }>('/sessions/discover'),
    ])
      .then(([mine, disc]) => {
        setMySessions(mine.sessions);
        setDiscoverSessions(disc.sessions);
        setPreferredSkills(disc.preferredSkills || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  // Unrated completed sessions waiting for viewer's rating (especially our 6-min sample session!)
  const unratedForMe = mySessions.filter(
    (s) => s.status === 'completed' && s.learnerId === user?.id && !s.feedback
  );

  const handleJoinClass = async (sessionId: string) => {
    try {
      await api(`/sessions/${sessionId}/join`, { method: 'POST' });
      navigate(`/sessions/${sessionId}/room`);
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  const handleCancel = async (id: string) => {
    await api(`/sessions/${id}/cancel`, { method: 'POST' });
    load();
  };

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingTarget) return;
    setFbError('');
    try {
      const res = await api<{ settlement: { ratingBonus: number; teacherDelta: number } }>(
        `/sessions/${ratingTarget.id}/feedback`,
        {
          method: 'POST',
          body: JSON.stringify({
            rating,
            tags: [],
            comment,
            topicsAchieved: ratingTarget.timeline.filter((t) => !t.isDefaultIntro).map((t) => t.id),
          }),
        }
      );
      setRatingTarget(null);
      setComment('');
      setNotice(
        res.settlement.ratingBonus > 0
          ? `Rating saved (${rating}/5). Mentor received +${res.settlement.teacherDelta.toFixed(1)} cr and +${res.settlement.ratingBonus.toFixed(1)} cr quality bonus.`
          : `Rating saved (${rating}/5).`
      );
      load();
      refreshUser();
    } catch (err) {
      setFbError((err as Error).message);
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportError('');
    try {
      const res = await api<{ creditHoldApplied: boolean }>(`/sessions/${reportTarget.id}/report`, {
        method: 'POST',
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim(),
          confirmParticipated: reportConfirmed,
        }),
      });
      setReportTarget(null);
      setReportDetails('');
      setReportConfirmed(false);
      setNotice(
        res.creditHoldApplied
          ? 'Report submitted. Credits for this session are frozen pending Admin review.'
          : 'Report submitted to the Admin moderation queue.'
      );
      load();
    } catch (err) {
      setReportError((err as Error).message);
    }
  };

  const matchesSearch = (blob: string) =>
    !search.trim() || blob.toLowerCase().includes(search.toLowerCase());

  const filteredDiscover = discoverSessions.filter((s) =>
    matchesSearch(`${s.title} ${s.skillName} ${s.skillCategory} ${s.teacherName}`)
  );

  const filteredMine = mySessions.filter((s) => {
    const ok =
      (tab === 'upcoming' && (s.status === 'scheduled' || s.status === 'live')) ||
      (tab === 'completed' && s.status === 'completed') ||
      (tab === 'cancelled' && s.status === 'cancelled');
    return ok && matchesSearch(`${s.title} ${s.skillName} ${s.teacherName} ${s.learnerName}`);
  });

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Sessions
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            {preferredSkills.length > 0
              ? `Sorted first for your learning goals: ${preferredSkills.join(', ')}.`
              : 'Browse peer sessions or manage your upcoming live rooms.'}
          </p>
        </div>
        <Link to="/explore?tab=skills" className="edu-btn-primary self-start md:self-auto">
          + Book new session
        </Link>
      </div>

      {/* CLEARLY VISIBLE Pending Rating Banner (highlights sample 6-min session immediately!) */}
      {unratedForMe.length > 0 && (
        <section className="edu-card border-[var(--amber)]/40 bg-[var(--amber-soft)] p-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <span className="edu-badge bg-[#B45309] text-white">
                <Star size={12} fill="currentColor" /> Action needed · Rate your mentor
              </span>
              <h2 className="mt-2 font-display text-[19px] font-bold text-[var(--ink)]">
                {unratedForMe[0].title}
              </h2>
              <p className="mt-0.5 text-[14px] text-[var(--ink-soft)]">
                With <strong>{unratedForMe[0].teacherName}</strong> ·{' '}
                {unratedForMe[0].isSample
                  ? 'Sample session (bypasses the 10-minute credit threshold so you can test ratings immediately).'
                  : `${formatDuration(unratedForMe[0].actualDurationSeconds)} completed.`}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setRatingTarget(unratedForMe[0]);
                  setRating(5);
                  setFbError('');
                }}
                className="edu-btn-primary"
              >
                <Star size={15} fill="currentColor" /> Rate now (1–5)
              </button>
              {!unratedForMe[0].myReport && (
                <button
                  type="button"
                  onClick={() => {
                    setReportTarget(unratedForMe[0]);
                    setReportError('');
                  }}
                  className="edu-btn-secondary text-[var(--danger)]"
                >
                  <Flag size={14} /> Report issue
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {notice && (
        <div className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-[14px] font-medium text-[var(--success)]">
          {notice}
        </div>
      )}

      {/* Clean Toolbar */}
      <div className="edu-card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['for_you', `For you (${discoverSessions.length})`],
            ['upcoming', 'My Upcoming'],
            ['completed', 'My Completed'],
            ['cancelled', 'Cancelled'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`cursor-pointer rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                tab === key ? 'bg-[var(--ink)] text-white' : 'text-[var(--ink-soft)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-[260px]">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter sessions..."
              className="edu-input min-h-[38px] pl-9 text-[13px]"
            />
          </div>
          {tab !== 'for_you' && (
            <div className="flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border)' }}>
              <button type="button" onClick={() => setViewMode('grid')} className={`cursor-pointer rounded-md p-2 ${viewMode === 'grid' ? 'bg-[var(--surface-muted)]' : 'text-[var(--muted)]'}`} aria-label="Grid view"><LayoutGrid size={16} /></button>
              <button type="button" onClick={() => setViewMode('list')} className={`cursor-pointer rounded-md p-2 ${viewMode === 'list' ? 'bg-[var(--surface-muted)]' : 'text-[var(--muted)]'}`} aria-label="List view"><List size={16} /></button>
            </div>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => <div key={n} className="h-[360px] animate-pulse rounded-xl bg-[var(--surface-muted)]" />)}
        </div>
      ) : tab === 'for_you' ? (
        filteredDiscover.length === 0 ? (
          <div className="edu-card p-10 text-center text-[var(--muted)]">No sessions match your filter.</div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDiscover.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                isParticipant={s.teacherId === user?.id || Boolean(s.isEnrolled)}
                isTeacher={s.teacherId === user?.id}
                onJoin={
                  s.teacherId !== user?.id && !s.isEnrolled && (s.status === 'scheduled' || s.status === 'live')
                    ? () => handleJoinClass(s.id)
                    : undefined
                }
                ctaLabel={s.teacherId === user?.id || s.isEnrolled ? 'Open room' : 'Explore & book'}
                ctaTo={s.teacherId === user?.id || s.isEnrolled ? `/sessions/${s.id}/room` : `/skills/${s.skillId}`}
              />
            ))}
          </div>
        )
      ) : filteredMine.length === 0 ? (
        <div className="edu-card p-12 text-center">
          <p className="text-[16px] text-[var(--muted)]">No {tab} sessions yet.</p>
          <Link to="/explore" className="edu-btn-primary mt-4">Explore skills</Link>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredMine.map((s) => (
            <SessionCard
              key={s.id}
              session={{
                id: s.id,
                title: s.title,
                goal: s.goal,
                status: s.status,
                scheduledAt: s.scheduledAt,
                durationMins: s.durationMins,
                actualDurationSeconds: s.actualDurationSeconds,
                skillId: s.skillId,
                skillSlug: s.skillSlug,
                skillName: s.skillName,
                skillCategory: s.skillCategory,
                teacherName: s.teacherName,
                teacherAvatar: s.teacherAvatar,
                learnerName: s.learnerName,
                topicCount: s.timeline.length,
                rating: s.feedback?.rating || 0,
                isSample: s.isSample,
                creditHold: s.creditHold,
                hasReported: Boolean(s.myReport),
              }}
              isParticipant
              isTeacher={s.teacherId === user?.id}
              hasFeedback={Boolean(s.feedback)}
              onRate={() => setRatingTarget(s)}
              onReport={() => {
                setReportTarget(s);
                setReportError('');
              }}
              onCancel={() => handleCancel(s.id)}
              onViewTimeline={() => setTimelineSession(s)}
            />
          ))}
        </div>
      ) : (
        <div className="edu-card divide-y" style={{ borderColor: 'var(--border)' }}>
          {filteredMine.map((s) => {
            const isTeacher = s.teacherId === user?.id;
            return (
              <div key={s.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="edu-badge edu-badge-brand">{s.skillName}</span>
                    {s.isSample && <span className="edu-badge edu-badge-amber">Sample</span>}
                    <span className="edu-badge edu-badge-neutral capitalize">{s.status}</span>
                  </div>
                  <h3 className="mt-1 font-display text-[17px] font-bold">{s.title}</h3>
                  <p className="text-[13px] text-[var(--muted)]">{isTeacher ? `Teaching ${s.learnerName}` : `Mentor: ${s.teacherName}`} · {s.status === 'completed' ? formatDuration(s.actualDurationSeconds) : `${s.durationMins} min`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.status === 'completed' ? (
                    <button type="button" onClick={() => setTimelineSession(s)} className="edu-btn-secondary min-h-[36px] text-[13px]">Timeline</button>
                  ) : (
                    <Link to={`/sessions/${s.id}/room`} className="edu-btn-primary min-h-[36px] text-[13px]">Enter room</Link>
                  )}
                  {s.status === 'completed' && !isTeacher && !s.feedback && (
                    <button type="button" onClick={() => setRatingTarget(s)} className="edu-btn-primary min-h-[36px] text-[13px]"><Star size={13} fill="currentColor" /> Rate</button>
                  )}
                  {(s.status === 'live' || s.status === 'completed') && !s.myReport && (
                    <button type="button" onClick={() => setReportTarget(s)} className="edu-btn-secondary min-h-[36px] text-[13px] text-[var(--danger)]"><Flag size={13} /> Report</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Timeline Drawer */}
      {timelineSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/60 p-4">
          <div className="edu-card max-h-[85vh] w-full max-w-[600px] overflow-y-auto p-6 md:p-8">
            <div className="flex items-start justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
              <div>
                <span className="edu-badge edu-badge-brand">{timelineSession.skillName}</span>
                <h2 className="mt-2 font-display text-[22px] font-bold">{timelineSession.title}</h2>
                <p className="font-mono-num text-[13px] text-[var(--muted)]">Total: {formatDuration(timelineSession.actualDurationSeconds)}</p>
              </div>
              <button type="button" onClick={() => setTimelineSession(null)} className="edu-btn-ghost p-2"><X size={18} /></button>
            </div>
            <div className="relative mt-6 pl-6">
              <div className="timeline-rail absolute bottom-2 left-[5px] top-2 w-[2px]" />
              <ul className="space-y-4">
                {timelineSession.timeline.map((t) => (
                  <li key={t.id} className="relative">
                    <span className="absolute -left-[22px] top-[6px] h-[10px] w-[10px] rounded-full bg-[var(--brand)]" />
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold">{t.title}</span>
                      <span className="font-mono-num text-[13px] text-[var(--muted)]">{formatDuration(t.durationSeconds)}</span>
                    </div>
                    {t.note && <p className="mt-0.5 text-[13px] text-[var(--muted)]">{t.note}</p>}
                    {t.subTopics.length > 0 && (
                      <ul className="mt-2 space-y-1 border-l pl-3" style={{ borderColor: 'var(--border)' }}>
                        {t.subTopics.map((sub) => (
                          <li key={sub.id} className="flex justify-between text-[13px]">
                            <span>{sub.title}</span>
                            <span className="font-mono-num text-[var(--muted)]">{formatDuration(sub.durationSeconds)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              {timelineSession.learnerId === user?.id && !timelineSession.feedback && (
                <button type="button" onClick={() => { setTimelineSession(null); setRatingTarget(timelineSession); }} className="edu-btn-primary"><Star size={14} fill="currentColor" /> Rate mentor</button>
              )}
              {!timelineSession.myReport && (
                <button type="button" onClick={() => { setTimelineSession(null); setReportTarget(timelineSession); }} className="edu-btn-secondary text-[var(--danger)]"><Flag size={14} /> Report issue</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clean 5-Stars-Only Rating Modal (+ Report Option Below) */}
      {ratingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/65 p-4">
          <div className="edu-card w-full max-w-[400px] p-7 text-center">
            <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">Rate this session</h2>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              {ratingTarget.teacherName} · {ratingTarget.skillName}
            </p>
            <form onSubmit={submitFeedback} className="mt-5">
              <div className="my-4 flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`Rate ${n} stars`}
                    className="cursor-pointer rounded-lg bg-transparent p-1.5 transition-transform hover:scale-110"
                  >
                    <Star
                      size={36}
                      className={rating >= n ? 'text-[#B45309]' : 'text-[#D6D3D1]'}
                      fill={rating >= n ? '#B45309' : 'none'}
                    />
                  </button>
                ))}
              </div>
              {fbError && <p className="mb-3 text-[13px] text-[var(--danger)]">{fbError}</p>}
              <div className="flex flex-col gap-2">
                <button type="submit" className="edu-btn-primary w-full">Submit rating</button>
                <button type="button" onClick={() => setRatingTarget(null)} className="edu-btn-ghost w-full text-[13px]">Cancel</button>
              </div>
              {!ratingTarget.myReport && (
                <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const target = ratingTarget;
                      setRatingTarget(null);
                      setReportTarget(target);
                      setReportError('');
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent text-[13px] font-semibold text-[var(--danger)] hover:underline"
                  >
                    <Flag size={13} /> Report an issue with this session
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Anti-Abuse Report Issue Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/60 p-4">
          <div className="edu-card w-full max-w-[520px] p-6 md:p-8">
            <div className="flex items-center gap-2 text-[var(--danger)]">
              <Flag size={18} />
              <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">Report a session issue</h2>
            </div>
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              Session: <strong>{reportTarget.title}</strong> ({formatDuration(reportTarget.actualDurationSeconds)} tracked).
              Reports require specific details so admins can review fairly without false claims.
            </p>
            <form onSubmit={submitReport} className="mt-5 space-y-4">
              <div>
                <label className="edu-label" htmlFor="rp-reason">Reason</label>
                <select id="rp-reason" value={reportReason} onChange={(e) => setReportReason(e.target.value as typeof reportReason)} className="edu-input">
                  {REPORT_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="edu-label" htmlFor="rp-details">What happened? (minimum 25 characters)</label>
                <textarea
                  id="rp-details"
                  rows={4}
                  required
                  minLength={25}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  className="edu-input"
                  placeholder="Describe what happened, approximate time, and what was missing..."
                />
                <p className="mt-1 text-[12px] text-[var(--muted)]">
                  {reportDetails.trim().length}/25 min chars
                </p>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg bg-[var(--bg)] p-3 text-[13px] text-[var(--ink-soft)]">
                <input
                  type="checkbox"
                  checked={reportConfirmed}
                  onChange={(e) => setReportConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[var(--brand)]"
                />
                <span>
                  I actually participated in this session and confirm this report reflects what occurred. False reports may result in account review.
                </span>
              </label>
              {reportError && <p className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-[13px] font-medium text-[var(--danger)]">{reportError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReportTarget(null)} className="edu-btn-secondary">Cancel</button>
                <button type="submit" disabled={!reportConfirmed || reportDetails.trim().length < 25} className="edu-btn-primary bg-[var(--danger)] border-[var(--danger)] hover:bg-[#912018]">
                  Submit report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
