import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Star } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { SessionCard } from '../components/SessionCard';
import { CourseCover } from '../components/CourseCover';
import { initials } from '../types';

interface SkillHubData {
  skill: {
    id: string;
    name: string;
    slug: string;
    category: string;
    summary: string;
    thumbnailUrl: string;
    overviewBullets: string[];
    prepTips: string[];
    hasQuiz: boolean;
    quizCount: number;
  };
  mentors: Array<{
    id: string;
    name: string;
    department: string;
    yearOfStudy: string;
    bio: string;
    avatarUrl: string | null;
    level: string;
    note: string;
    completedTaught: number;
    avgRating: number;
    reviewCount: number;
    mentorTier: string;
  }>;
  sessions: Array<{
    id: string;
    title: string;
    goal: string;
    status: 'scheduled' | 'live' | 'completed';
    scheduledAt: string;
    durationMins: number;
    actualDurationSeconds: number;
    teacherId: string;
    teacherName: string;
    teacherAvatar: string | null;
    topicCount: number;
    rating: number;
    thumbnailUrl: string;
  }>;
  requests: Array<{
    id: string;
    title: string;
    description: string;
    urgency: string;
    preferredWindow: string;
    durationMins: number;
    requesterName: string;
    requesterDepartment: string;
  }>;
}

export function SkillHubPage() {
  const { skillId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [data, setData] = useState<SkillHubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick booking modal
  const [bookingMentor, setBookingMentor] = useState<SkillHubData['mentors'][0] | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookGoal, setBookGoal] = useState('');
  const [bookWhen, setBookWhen] = useState(() => {
    const d = new Date(Date.now() + 86_400_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [bookDuration, setBookDuration] = useState(45);
  const [bookError, setBookError] = useState('');

  useEffect(() => {
    if (!skillId) return;
    setLoading(true);
    api<SkillHubData>(`/skills/${skillId}`)
      .then((res) => {
        setData(res);
        setBookTitle(`${res.skill.name} peer session`);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [skillId]);

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth');
      return;
    }
    if (!data || !bookingMentor) return;
    setBookError('');
    try {
      const res = await api<{ session: { id: string } }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: bookingMentor.id,
          skillId: data.skill.id,
          title: bookTitle,
          goal: bookGoal,
          scheduledAt: new Date(bookWhen).toISOString(),
          durationMins: bookDuration,
        }),
      });
      setBookingMentor(null);
      navigate(`/sessions/${res.session.id}/room`);
    } catch (err) {
      setBookError((err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-12 md:px-6">
        <div className="h-[260px] animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-16 md:px-6">
        <p className="text-[var(--danger)]">{error || 'Skill not found.'}</p>
        <Link to="/explore" className="edu-btn-secondary mt-4">Back to catalog</Link>
      </div>
    );
  }

  const { skill, mentors, sessions, requests } = data;

  return (
    <div>
      {/* Udemy-style Skill Hub Banner */}
      <section className="border-b bg-[var(--ink)] text-white" style={{ borderColor: 'var(--border)' }}>
        <div className="mx-auto grid max-w-[1380px] grid-cols-1 items-center gap-8 px-4 py-10 md:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Link to="/explore" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/75 hover:text-white">
              <ArrowLeft size={14} /> Back to all skills
            </Link>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="edu-badge bg-white/15 text-white">{skill.category}</span>
              <span className="edu-badge bg-white/15 text-white">
                {mentors.length} {mentors.length === 1 ? 'peer mentor' : 'peer mentors'}
              </span>
              {skill.hasQuiz && (
                <span className="edu-badge bg-[#166534] text-white">Self-check available</span>
              )}
            </div>
            <h1 className="mt-3 font-display text-[32px] font-extrabold tracking-[-0.02em] md:text-[42px]">
              {skill.name}
            </h1>
            <p className="mt-3 max-w-[60ch] text-[16px] leading-[1.6] text-white/80">
              {skill.summary}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {user?.role === 'admin' ? (
                <span className="edu-badge bg-white/15 px-3 py-2 text-white">
                  Admin browse mode (teaching & booking disabled)
                </span>
              ) : (
                <>
                  {mentors[0] && (
                    <button
                      type="button"
                      onClick={() => (user ? setBookingMentor(mentors[0]) : navigate('/auth'))}
                      className="edu-btn-primary"
                    >
                      Book a session
                    </button>
                  )}
                  {skill.hasQuiz && (
                    <Link
                      to={user ? `/quizzes/${skill.id}` : '/auth'}
                      className="inline-flex items-center justify-center rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold text-white hover:bg-white/10"
                    >
                      Take self-check ({skill.quizCount} questions)
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="aspect-[16/9] overflow-hidden rounded-xl border border-white/15">
              <CourseCover skillKey={skill.slug || skill.name} category={skill.category} />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1380px] space-y-12 px-4 py-10 md:px-6">
        {/* What you'll cover & prep tips */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="edu-card p-6 lg:col-span-8">
            <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">
              What you will cover in live sessions
            </h2>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {skill.overviewBullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5 text-[14px] leading-[1.5] text-[var(--ink-soft)]">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--success)]" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </section>

          <aside className="edu-card bg-[var(--brand-soft)] p-6 lg:col-span-4" style={{ borderColor: '#E7C8BA' }}>
            <h2 className="font-display text-[17px] font-bold text-[var(--ink)]">Before you join</h2>
            <ul className="mt-3 space-y-2.5 text-[14px] text-[var(--ink-soft)]">
              {skill.prepTips.map((t) => (
                <li key={t}>• {t}</li>
              ))}
            </ul>
          </aside>
        </div>

        {/* Peer Mentors Teaching This Skill */}
        <section>
          <h2 className="font-display text-[22px] font-extrabold text-[var(--ink)]">
            Peer mentors teaching {skill.name} ({mentors.length})
          </h2>
          {mentors.length === 0 ? (
            <div className="edu-card mt-4 p-6">
              <p className="text-[15px] text-[var(--muted)]">
                No mentor has listed this skill yet. Post a learning request so someone can step up!
              </p>
              <Link to="/requests" className="edu-btn-secondary mt-4">Post learning request</Link>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {mentors.map((m) => (
                <div key={m.id} className="edu-card flex flex-col p-5">
                  <div className="flex items-start gap-3.5">
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt={m.name} className="h-14 w-14 rounded-full object-cover" />
                    ) : (
                      <span
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[15px] font-bold text-white"
                        style={{ backgroundColor: 'var(--ink)' }}
                      >
                        {initials(m.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <Link to={`/passport/${m.id}`} className="truncate font-display text-[17px] font-bold text-[var(--ink)] hover:text-[var(--brand)]">
                          {m.name}
                        </Link>
                        {m.avgRating > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono-num text-[13px] font-semibold text-[var(--amber)]">
                            <Star size={13} fill="currentColor" /> {m.avgRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-[var(--muted)]">{m.department} · {m.yearOfStudy}</p>
                      <span className="edu-badge edu-badge-brand mt-1.5">{m.level}</span>
                    </div>
                  </div>
                  <p className="mt-3 text-[14px] leading-[1.5] text-[var(--ink-soft)]">
                    {m.note || m.bio}
                  </p>
                  <div className="mt-auto flex items-center gap-2 pt-4">
                    {user?.id !== m.id && user?.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => (user ? setBookingMentor(m) : navigate('/auth'))}
                        className="edu-btn-primary min-h-[38px] flex-1 text-[13px]"
                      >
                        Book session
                      </button>
                    )}
                    <Link to={`/passport/${m.id}`} className="edu-btn-secondary min-h-[38px] text-[13px]">
                      Passport
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pictorial Sessions Covering This Skill */}
        <section>
          <h2 className="font-display text-[22px] font-extrabold text-[var(--ink)]">
            Sessions in {skill.name} ({sessions.length})
          </h2>
          {sessions.length === 0 ? (
            <p className="mt-3 text-[15px] text-[var(--muted)]">No sessions scheduled for this skill yet.</p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {sessions.map((se) => (
                <SessionCard
                  key={se.id}
                  session={{
                    ...se,
                    skillId: skill.id,
                    skillSlug: skill.slug,
                    skillName: skill.name,
                    skillCategory: skill.category,
                  }}
                  ctaLabel={user && se.teacherId === user.id ? 'Open room' : 'Book mentor'}
                  ctaTo={user && se.teacherId === user.id ? `/sessions/${se.id}/room` : undefined}
                />
              ))}
            </div>
          )}
        </section>

        {/* Open Requests in This Skill */}
        {requests.length > 0 && (
          <section className="edu-card p-6">
            <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">
              Open requests needing {skill.name}
            </h2>
            <div className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
              {requests.map((r) => (
                <div key={r.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="font-semibold text-[var(--ink)]">{r.title}</h3>
                    <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                      {r.requesterName} ({r.requesterDepartment}) · <Clock size={12} className="inline" /> {r.preferredWindow}
                    </p>
                  </div>
                  <Link to="/requests" className="edu-btn-secondary min-h-[36px] text-[13px]">
                    {user?.role === 'admin' ? 'Moderate request' : 'Offer to teach'}
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Booking Modal */}
      {bookingMentor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/60 p-4">
          <div className="edu-card w-full max-w-[500px] p-6 md:p-8">
            <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">
              Book {skill.name} with {bookingMentor.name}
            </h2>
            <form onSubmit={submitBooking} className="mt-5 space-y-4">
              <div>
                <label className="edu-label" htmlFor="hub-title">Session title</label>
                <input id="hub-title" type="text" required value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} className="edu-input" />
              </div>
              <div>
                <label className="edu-label" htmlFor="hub-goal">Your goal</label>
                <textarea id="hub-goal" rows={3} value={bookGoal} onChange={(e) => setBookGoal(e.target.value)} className="edu-input" placeholder="Describe what you want to learn or debug..." />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="edu-label" htmlFor="hub-when">Date & time</label>
                  <input id="hub-when" type="datetime-local" required value={bookWhen} onChange={(e) => setBookWhen(e.target.value)} className="edu-input" />
                </div>
                <div>
                  <label className="edu-label" htmlFor="hub-dur">Duration</label>
                  <select id="hub-dur" value={bookDuration} onChange={(e) => setBookDuration(Number(e.target.value))} className="edu-input">
                    <option value={30}>30 minutes</option>
                    <option value={45}>45 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>
              </div>
              {bookError && <p className="text-[14px] text-[var(--danger)]">{bookError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBookingMentor(null)} className="edu-btn-secondary">Cancel</button>
                <button type="submit" className="edu-btn-primary">Confirm session</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
