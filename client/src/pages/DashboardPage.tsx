import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Repeat2, Star } from 'lucide-react';
import { api } from '../api';
import { SessionCard } from '../components/SessionCard';
import { CourseCover } from '../components/CourseCover';
import { formatDuration, type DashboardPayload } from '../types';

export function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'learning' | 'teaching'>('learning');

  useEffect(() => {
    api<DashboardPayload>('/dashboard')
      .then(setData)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-10 md:px-6">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-16 md:px-6">
        <p className="text-[var(--danger)]">{error || 'Could not load dashboard.'}</p>
      </div>
    );
  }

  const { user, kpis, upcomingSessions, completedSessions, progress, teachingExpertise = [], ledger, topLoop } = data;
  const unratedSample = completedSessions.find((s) => s.learnerId === user.id && !s.feedback);

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 md:px-6 md:py-10">
      {/* Header prioritizing identity, skills & expertise (NOT credits!) */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[var(--brand)]">
            {kpis.mentorTier} · {user.department || 'Student'}
          </p>
          <h1 className="mt-1 font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            Tracking <strong className="text-[var(--ink)]">{progress.length} skills learning</strong> and{' '}
            <strong className="text-[var(--ink)]">{teachingExpertise.length} areas of expertise</strong>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/explore" className="edu-btn-primary">
            Explore skills
          </Link>
          <Link to="/profile" className="edu-btn-secondary">
            Manage my skills
          </Link>
          <Link to={`/passport/${user.id}`} className="edu-btn-secondary">
            Skill Passport
          </Link>
        </div>
      </div>

      {/* Primary KPI Strip — SKILLS & EXPERTISE FIRST, Credits tucked last */}
      <section className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="edu-card p-5">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[13px] font-semibold">Skills learning</span>
            <BookOpen size={17} className="text-[var(--brand)]" />
          </div>
          <p className="font-mono-num mt-2 text-[28px] font-bold text-[var(--ink)]">
            {progress.length}
          </p>
          <p className="mt-1 text-[12px] text-[var(--muted)]">{kpis.hoursLearned} hrs studied</p>
        </div>

        <div className="edu-card p-5">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[13px] font-semibold">Teaching expertise</span>
            <GraduationCap size={17} className="text-[var(--success)]" />
          </div>
          <p className="font-mono-num mt-2 text-[28px] font-bold text-[var(--ink)]">
            {teachingExpertise.length}
          </p>
          <p className="mt-1 text-[12px] text-[var(--muted)]">{kpis.hoursTaught} hrs taught</p>
        </div>

        <div className="edu-card p-5">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[13px] font-semibold">Mentor rating</span>
            <Star size={17} className="text-[var(--amber)]" />
          </div>
          <p className="font-mono-num mt-2 text-[28px] font-bold text-[var(--ink)]">
            {kpis.avgRating > 0 ? `${kpis.avgRating.toFixed(1)}` : 'New'}
          </p>
          <p className="mt-1 text-[12px] text-[var(--muted)]">{kpis.reviewCount} peer reviews</p>
        </div>

        <div className="edu-card bg-[var(--surface-muted)] p-5">
          <div className="flex items-center justify-between text-[var(--muted)]">
            <span className="text-[13px] font-semibold">Skill credits</span>
            <Repeat2 size={17} />
          </div>
          <p className="font-mono-num mt-2 text-[28px] font-bold text-[var(--ink)]">
            {kpis.creditBalance.toFixed(1)}
          </p>
          <p className="mt-1 text-[12px] text-[var(--muted)]">
            {kpis.activeLoopsCount} active loops found
          </p>
        </div>
      </section>

      {/* Prominent Pending Rating Callout right on Dashboard */}
      {unratedSample && (
        <div className="edu-card mt-6 flex flex-col justify-between gap-4 border-[var(--amber)]/40 bg-[var(--amber-soft)] p-5 md:flex-row md:items-center">
          <div>
            <span className="edu-badge bg-[#B45309] text-white">
              <Star size={12} fill="currentColor" /> Pending rating{unratedSample.isSample ? ' · Sample session' : ''}
            </span>
            <p className="mt-1.5 font-display text-[17px] font-bold text-[var(--ink)]">{unratedSample.title}</p>
            <p className="text-[13px] text-[var(--ink-soft)]">
              With {unratedSample.teacherName} — rate your experience or report an issue directly from Sessions.
            </p>
          </div>
          <Link to="/sessions" className="edu-btn-primary shrink-0">
            <Star size={14} fill="currentColor" /> Rate or report
          </Link>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="mt-9 grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* LEFT (8 cols): SKILLS & EXPERTISE FIRST + UPCOMING PICTORIAL SESSIONS */}
        <div className="space-y-9 xl:col-span-8">
          {/* Skills & Expertise Tabbed Visual Cards */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('learning')}
                  className={`cursor-pointer rounded-lg px-4 py-2 text-[14px] font-bold transition-colors ${
                    activeTab === 'learning'
                      ? 'bg-[var(--ink)] text-white'
                      : 'text-[var(--ink-soft)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  My Learning ({progress.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('teaching')}
                  className={`cursor-pointer rounded-lg px-4 py-2 text-[14px] font-bold transition-colors ${
                    activeTab === 'teaching'
                      ? 'bg-[var(--ink)] text-white'
                      : 'text-[var(--ink-soft)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  My Expertise ({teachingExpertise.length})
                </button>
              </div>
              <Link to="/profile" className="text-[13px] font-semibold text-[var(--brand)] hover:underline">
                + Add or edit skills
              </Link>
            </div>

            {activeTab === 'learning' ? (
              progress.length === 0 ? (
                <div className="edu-card mt-5 p-8 text-center">
                  <p className="text-[16px] font-medium text-[var(--ink)]">You haven't picked any skills to learn yet.</p>
                  <Link to="/explore" className="edu-btn-primary mt-4">Browse skill catalog</Link>
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                  {progress.map((item) => {
                    const progressPct =
                      item.bestQuizScore !== null
                        ? Math.max(25, item.bestQuizScore)
                        : item.totalMinutes > 0
                          ? Math.min(85, Math.round((item.totalMinutes / 90) * 100))
                          : 10;
                    const needsReview = item.bestQuizScore !== null && item.bestQuizScore < 65;

                    return (
                      <article key={item.skillId} className="edu-card edu-card-interactive overflow-hidden flex flex-col">
                        <Link to={`/skills/${item.skillId}`} className="relative block aspect-[16/8] overflow-hidden border-b" style={{ borderColor: 'var(--border)' }}>
                          <CourseCover skillKey={item.skillId} category={item.category} />
                          <div className="absolute left-3 top-3">
                            <span className="edu-badge bg-white/95 text-[var(--ink)] shadow-sm">{item.category}</span>
                          </div>
                          <div className="absolute right-3 top-3">
                            <span
                              className={`edu-badge ${
                                needsReview
                                  ? 'edu-badge-danger'
                                  : item.mastery === 'Strong' || item.mastery === 'Solid'
                                    ? 'edu-badge-success'
                                    : 'bg-white/95 text-[var(--ink-soft)]'
                              }`}
                            >
                              {item.bestQuizScore !== null ? `Quiz ${item.bestQuizScore}%` : item.mastery}
                            </span>
                          </div>
                        </Link>

                        <div className="flex flex-1 flex-col p-4">
                          <Link to={`/skills/${item.skillId}`} className="no-underline">
                            <h3 className="font-display text-[17px] font-bold text-[var(--ink)] hover:text-[var(--brand)]">
                              {item.name}
                            </h3>
                          </Link>
                          <p className="mt-1 text-[13px] text-[var(--muted)]">
                            {item.totalMinutes} min studied · {item.sessionsCompleted} sessions completed
                          </p>

                          {/* Clean mastery bar */}
                          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${progressPct}%`,
                                backgroundColor: needsReview ? 'var(--brand)' : 'var(--success)',
                              }}
                            />
                          </div>

                          {needsReview && item.latestWeakTopics.length > 0 && (
                            <p className="mt-2.5 rounded-md bg-[var(--brand-soft)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--brand)]">
                              Review: {item.latestWeakTopics.join(', ')}
                            </p>
                          )}

                          {item.topicsCovered.length > 0 && !needsReview && (
                            <p className="mt-2.5 line-clamp-1 text-[12px] text-[var(--muted)]">
                              Covered: {item.topicsCovered.join(', ')}
                            </p>
                          )}

                          <div className="mt-auto flex flex-wrap gap-2 pt-4">
                            <Link to={`/skills/${item.skillId}`} className="edu-btn-primary min-h-[36px] flex-1 text-[13px]">
                              {needsReview ? 'Book peer help' : 'Open skill'}
                            </Link>
                            {item.quizAvailable && (
                              <Link to={`/quizzes/${item.skillId}`} className="edu-btn-secondary min-h-[36px] text-[13px]">
                                Self-check
                              </Link>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            ) : teachingExpertise.length === 0 ? (
              <div className="edu-card mt-5 p-8 text-center">
                <p className="text-[16px] font-medium text-[var(--ink)]">Add skills you know well to start mentoring peers.</p>
                <Link to="/profile" className="edu-btn-primary mt-4">Add teaching expertise</Link>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                {teachingExpertise.map((exp) => (
                  <article key={exp.skillId} className="edu-card edu-card-interactive overflow-hidden flex flex-col">
                    <Link to={`/skills/${exp.skillId}`} className="relative block aspect-[16/8] overflow-hidden border-b" style={{ borderColor: 'var(--border)' }}>
                      <CourseCover skillKey={exp.skillId} category={exp.category} />
                      <div className="absolute left-3 top-3">
                        <span className="edu-badge bg-white/95 text-[var(--ink)] shadow-sm">{exp.level}</span>
                      </div>
                      {exp.openDemandCount > 0 && (
                        <div className="absolute right-3 top-3">
                          <span className="edu-badge bg-[#B3471E] text-white">
                            {exp.openDemandCount} waiting
                          </span>
                        </div>
                      )}
                    </Link>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-[17px] font-bold text-[var(--ink)]">{exp.name}</h3>
                        {exp.avgRating > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono-num text-[13px] font-semibold text-[var(--amber)]">
                            <Star size={13} fill="currentColor" /> {exp.avgRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] text-[var(--muted)]">
                        {exp.sessionsTaught} taught · {exp.minutesTaught} min mentored
                      </p>
                      {exp.note && (
                        <p className="mt-2 line-clamp-2 text-[13px] text-[var(--ink-soft)]">{exp.note}</p>
                      )}
                      <div className="mt-auto flex gap-2 pt-4">
                        <Link to="/requests" className="edu-btn-primary min-h-[36px] flex-1 text-[13px]">
                          Browse requests
                        </Link>
                        <Link to={`/skills/${exp.skillId}`} className="edu-btn-secondary min-h-[36px] text-[13px]">
                          Skill hub
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Pictorial Upcoming & Live Sessions */}
          <section>
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-[22px] font-extrabold text-[var(--ink)]">
                Upcoming & live sessions
              </h2>
              <Link to="/sessions" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--brand)] hover:underline">
                View all <ArrowRight size={14} />
              </Link>
            </div>

            {upcomingSessions.length === 0 ? (
              <div className="edu-card mt-4 p-8 text-center">
                <p className="text-[15px] text-[var(--muted)]">No upcoming sessions scheduled yet.</p>
                <Link to="/matches" className="edu-btn-primary mt-4">Find a mentor</Link>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
                {upcomingSessions.map((ses) => (
                  <SessionCard
                    key={ses.id}
                    session={{
                      id: ses.id,
                      title: ses.title,
                      goal: ses.goal,
                      status: ses.status,
                      scheduledAt: ses.scheduledAt,
                      durationMins: ses.durationMins,
                      actualDurationSeconds: ses.actualDurationSeconds,
                      skillId: ses.skillId,
                      skillSlug: ses.skillSlug,
                      skillName: ses.skillName,
                      skillCategory: ses.skillCategory,
                      teacherName: ses.teacherName,
                      teacherAvatar: ses.teacherAvatar,
                      learnerName: ses.learnerName,
                      topicCount: ses.timeline.length,
                    }}
                    isParticipant
                    isTeacher={ses.teacherId === user.id}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT (4 cols): Loop Recommendation + Recent Timelines + Secondary Credit Ledger */}
        <aside className="space-y-6 xl:col-span-4">
          {topLoop && (
            <section className="edu-card border-[var(--brand)]/30 bg-[var(--brand-soft)] p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="edu-badge bg-[var(--brand)] text-white">
                  {topLoop.length === 3 ? '3-peer skill loop' : '2-way swap'}
                </span>
                <span className="font-mono-num text-[13px] font-bold text-[var(--brand)]">
                  Score {topLoop.score}
                </span>
              </div>
              <h3 className="mt-3 font-display text-[17px] font-bold text-[var(--ink)]">
                {topLoop.summary}
              </h3>
              <ul className="mt-3 space-y-1.5 text-[13px] text-[var(--ink-soft)]">
                {topLoop.edges.map((e, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="shrink-0 text-[var(--brand)]" />
                    <span><strong>{e.fromUserName.split(' ')[0]}</strong> teaches {e.skillName}</span>
                  </li>
                ))}
              </ul>
              <Link to="/matches?tab=loops" className="edu-btn-primary mt-4 w-full min-h-[38px] text-[13px]">
                Inspect all loops
              </Link>
            </section>
          )}

          {/* Recent Completed Sessions */}
          <section className="edu-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-bold text-[var(--ink)]">Recent completed</h2>
              <Link to="/sessions" className="text-[13px] font-semibold text-[var(--brand)] hover:underline">All</Link>
            </div>
            <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
              {completedSessions.slice(0, 4).map((ses) => (
                <li key={ses.id} className="py-3 first:pt-0 last:pb-0">
                  <Link to={`/sessions/${ses.id}/room`} className="block no-underline group">
                    <p className="text-[14px] font-semibold text-[var(--ink)] group-hover:text-[var(--brand)]">
                      {ses.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--muted)]">
                      {ses.skillName} · <span className="font-mono-num">{formatDuration(ses.actualDurationSeconds)}</span> · {ses.timeline.length} topics
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Compact Secondary Credits Ledger */}
          <section className="edu-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-bold text-[var(--ink)]">Credits activity</h2>
              <span className="font-mono-num text-[14px] font-bold text-[var(--ink)]">
                {kpis.creditBalance.toFixed(1)} cr
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-[var(--muted)]">Secondary balance earned from mentoring sessions</p>
            <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
              {ledger.slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[13px] first:pt-0 last:pb-0">
                  <span className="truncate text-[var(--ink-soft)]">{entry.description}</span>
                  <span
                    className={`font-mono-num shrink-0 font-semibold ${
                      entry.delta >= 0 ? 'text-[var(--success)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {entry.delta >= 0 ? `+${entry.delta.toFixed(1)}` : entry.delta.toFixed(1)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
