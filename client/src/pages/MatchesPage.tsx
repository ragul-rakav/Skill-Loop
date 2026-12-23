import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Calendar, Search, Star } from 'lucide-react';
import { api } from '../api';
import { initials, type MatchCandidate, type SkillLoopResult } from '../types';

export function MatchesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'matches' | 'loops'>(searchParams.get('tab') === 'loops' ? 'loops' : 'matches');
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [loops, setLoops] = useState<SkillLoopResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [swapOnly, setSwapOnly] = useState(false);
  const [hasOverlap, setHasOverlap] = useState(false);
  const [category, setCategory] = useState('All');

  const [bookingPeer, setBookingPeer] = useState<MatchCandidate | null>(null);
  const [bookingSkillId, setBookingSkillId] = useState('');
  const [bookingTitle, setBookingTitle] = useState('');
  const [bookingGoal, setBookingGoal] = useState('');
  const [bookingWhen, setBookingWhen] = useState(() => {
    const d = new Date(Date.now() + 86_400_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [bookingDuration, setBookingDuration] = useState(45);
  const [bookingSaving, setBookingSaving] = useState(false);
  const [bookingError, setBookingError] = useState('');

  const loadData = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (swapOnly) params.set('swapOnly', 'true');
    if (hasOverlap) params.set('hasOverlap', 'true');
    if (category !== 'All') params.set('category', category);
    if (search.trim()) params.set('q', search.trim());

    api<{ matches: MatchCandidate[]; loops: SkillLoopResult[] }>(`/matches?${params.toString()}`)
      .then((res) => {
        setMatches(res.matches);
        setLoops(res.loops);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapOnly, hasOverlap, category]);

  const openBook = (peer: MatchCandidate) => {
    const targetSkill = peer.skillsTheyTeachMe[0];
    setBookingPeer(peer);
    setBookingSkillId(targetSkill?.skillId || '');
    setBookingTitle(targetSkill ? `${targetSkill.name} peer session` : 'Skill exchange session');
    setBookingGoal('');
    setBookingError('');
  };

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingPeer || !bookingSkillId) return;
    setBookingSaving(true);
    setBookingError('');
    try {
      const res = await api<{ session: { id: string } }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: bookingPeer.userId,
          skillId: bookingSkillId,
          title: bookingTitle,
          goal: bookingGoal,
          scheduledAt: new Date(bookingWhen).toISOString(),
          durationMins: bookingDuration,
        }),
      });
      setBookingPeer(null);
      navigate(`/sessions/${res.session.id}/room`);
    } catch (err) {
      setBookingError((err as Error).message);
    } finally {
      setBookingSaving(false);
    }
  };

  const categories = ['All', 'Programming', 'Data Analytics', 'Web Development', 'Design', 'Media', 'Communication', 'Leadership'];

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Matches & Skill Loops
          </h1>
          <p className="mt-1 max-w-[60ch] text-[15px] text-[var(--muted)]">
            Deterministic compatibility scoring paired with TF-IDF goal fit and a graph cycle detector for 3-peer skill circles.
          </p>
        </div>
        <div className="flex gap-1.5 rounded-lg bg-[var(--surface-muted)] p-1">
          <button
            type="button"
            onClick={() => setTab('matches')}
            className={`cursor-pointer rounded-md px-4 py-2 text-[14px] font-semibold ${
              tab === 'matches' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'
            }`}
          >
            Peer matches ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('loops')}
            className={`cursor-pointer rounded-md px-4 py-2 text-[14px] font-semibold ${
              tab === 'loops' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'
            }`}
          >
            Skill loops ({loops.length})
          </button>
        </div>
      </div>

      {error && <p className="mt-4 text-[var(--danger)]">{error}</p>}

      {tab === 'matches' ? (
        <>
          <form
            onSubmit={(e) => { e.preventDefault(); loadData(); }}
            className="edu-card mt-6 grid grid-cols-1 gap-4 p-4 md:grid-cols-12 md:items-end"
          >
            <div className="md:col-span-5">
              <label className="edu-label" htmlFor="m-q">Search skill or peer</label>
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                <input id="m-q" type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="edu-input pl-9" placeholder="SQL, Figma, Python..." />
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="edu-label" htmlFor="m-cat">Category</label>
              <select id="m-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="edu-input">
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-4 md:col-span-4 md:pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium">
                <input type="checkbox" checked={swapOnly} onChange={(e) => setSwapOnly(e.target.checked)} className="accent-[var(--brand)]" />
                2-way swaps only
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium">
                <input type="checkbox" checked={hasOverlap} onChange={(e) => setHasOverlap(e.target.checked)} className="accent-[var(--brand)]" />
                Shared slots
              </label>
              <button type="submit" className="edu-btn-secondary min-h-[36px] px-3 py-1 text-[13px]">Apply</button>
            </div>
          </form>

          {loading ? (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => <div key={n} className="h-64 animate-pulse rounded-xl bg-[var(--surface-muted)]" />)}
            </div>
          ) : matches.length === 0 ? (
            <div className="edu-card mt-6 p-10 text-center">
              <p className="text-[16px] text-[var(--muted)]">No peers match those filters yet.</p>
              <Link to="/profile" className="edu-btn-primary mt-4">Update your skills</Link>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {matches.map((m) => (
                <article key={m.userId} className="edu-card edu-card-interactive flex flex-col p-5">
                  <div className="flex items-start gap-3.5">
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt={m.name} className="h-14 w-14 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[16px] font-bold text-white" style={{ backgroundColor: 'var(--ink)' }}>
                        {initials(m.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <Link to={`/passport/${m.userId}`} className="truncate font-display text-[17px] font-bold text-[var(--ink)] hover:text-[var(--brand)]">
                          {m.name}
                        </Link>
                        <span className="edu-badge edu-badge-brand font-mono-num">{m.score} pts</span>
                      </div>
                      <p className="text-[13px] text-[var(--muted)]">{m.department} · {m.yearOfStudy}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
                        {m.isTwoWaySwap && <span className="edu-badge edu-badge-success">2-way swap</span>}
                        {m.avgRating > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-[var(--amber)]">
                            <Star size={12} fill="currentColor" /> {m.avgRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-2 text-[14px] text-[var(--ink-soft)]">{m.bio}</p>

                  <div className="mt-4 space-y-2 border-t pt-3 text-[13px]" style={{ borderColor: 'var(--border)' }}>
                    {m.skillsTheyTeachMe.length > 0 && (
                      <p>
                        <span className="font-semibold text-[var(--ink)]">Teaches you: </span>
                        <span className="text-[var(--ink-soft)]">{m.skillsTheyTeachMe.map((s) => s.name).join(', ')}</span>
                      </p>
                    )}
                    {m.skillsITeachThem.length > 0 && (
                      <p>
                        <span className="font-semibold text-[var(--ink)]">Wants from you: </span>
                        <span className="text-[var(--ink-soft)]">{m.skillsITeachThem.map((s) => s.name).join(', ')}</span>
                      </p>
                    )}
                    {m.overlappingSlots.length > 0 && (
                      <p className="inline-flex items-center gap-1 text-[var(--muted)]">
                        <Calendar size={12} /> {m.overlappingSlots.slice(0, 2).map((s) => `${s.day} ${s.start}-${s.end}`).join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="mt-auto flex gap-2 pt-4">
                    {m.skillsTheyTeachMe.length > 0 ? (
                      <button type="button" onClick={() => openBook(m)} className="edu-btn-primary min-h-[38px] flex-1 text-[13px]">
                        Book session
                      </button>
                    ) : null}
                    <Link to={`/passport/${m.userId}`} className="edu-btn-secondary min-h-[38px] text-[13px]">
                      Passport
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {loops.map((loop) => (
            <article key={loop.id} className="edu-card p-6">
              <div className="flex items-center justify-between gap-2">
                <span className={`edu-badge ${loop.length === 3 ? 'bg-[var(--brand)] text-white' : 'edu-badge-success'}`}>
                  {loop.length === 3 ? '3-peer circular loop' : 'Direct 2-way swap'}
                </span>
                <span className="font-mono-num text-[13px] font-bold text-[var(--ink)]">
                  Score {loop.score} · {loop.availabilityOverlap} shared slots
                </span>
              </div>
              <h2 className="mt-3 font-display text-[20px] font-bold text-[var(--ink)]">{loop.summary}</h2>

              <div className="mt-5 space-y-2.5">
                {loop.edges.map((e, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-[var(--bg)] px-4 py-3 text-[14px]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="font-semibold text-[var(--ink)]">{e.fromUserName}</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--brand)]">
                      teaches {e.skillName} <ArrowRight size={14} />
                    </span>
                    <span className="font-semibold text-[var(--ink)]">{e.toUserName}</span>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <Link to={`/passport/${loop.edges[loop.edges.length - 1].fromUserId}`} className="edu-btn-primary min-h-[38px] text-[13px]">
                  View mentor ({loop.edges[loop.edges.length - 1].fromUserName.split(' ')[0]})
                </Link>
                <Link to={`/passport/${loop.edges[0].toUserId}`} className="edu-btn-secondary min-h-[38px] text-[13px]">
                  View learner ({loop.edges[0].toUserName.split(' ')[0]})
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {bookingPeer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171614]/60 p-4">
          <div className="edu-card w-full max-w-[500px] p-6 md:p-8">
            <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">Book session with {bookingPeer.name}</h2>
            <form onSubmit={submitBooking} className="mt-5 space-y-4">
              <div>
                <label className="edu-label" htmlFor="bk-skill">Skill</label>
                <select id="bk-skill" value={bookingSkillId} onChange={(e) => setBookingSkillId(e.target.value)} className="edu-input">
                  {bookingPeer.skillsTheyTeachMe.map((s) => (
                    <option key={s.skillId} value={s.skillId}>{s.name} ({s.level})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="edu-label" htmlFor="bk-title">Title</label>
                <input id="bk-title" type="text" required value={bookingTitle} onChange={(e) => setBookingTitle(e.target.value)} className="edu-input" />
              </div>
              <div>
                <label className="edu-label" htmlFor="bk-goal">Goal</label>
                <textarea id="bk-goal" rows={3} value={bookingGoal} onChange={(e) => setBookingGoal(e.target.value)} className="edu-input" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="edu-label" htmlFor="bk-when">Date & time</label>
                  <input id="bk-when" type="datetime-local" required value={bookingWhen} onChange={(e) => setBookingWhen(e.target.value)} className="edu-input" />
                </div>
                <div>
                  <label className="edu-label" htmlFor="bk-dur">Duration</label>
                  <select id="bk-dur" value={bookingDuration} onChange={(e) => setBookingDuration(Number(e.target.value))} className="edu-input">
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
              </div>
              {bookingError && <p className="text-[14px] text-[var(--danger)]">{bookingError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBookingPeer(null)} className="edu-btn-secondary">Cancel</button>
                <button type="submit" disabled={bookingSaving} className="edu-btn-primary">
                  {bookingSaving ? 'Scheduling...' : 'Confirm session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
