import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Repeat2, Search, Star } from 'lucide-react';
import { api } from '../api';
import { SkillCard } from '../components/SkillCard';
import { SessionCard } from '../components/SessionCard';
import { initials, type CatalogPayload } from '../types';

export function LandingPage() {
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);

  const loadCatalog = (q = search, cat = selectedCategory) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (cat !== 'All') params.set('category', cat);
    api<CatalogPayload>(`/catalog?${params.toString()}`)
      .then(setCatalog)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCatalog('', selectedCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadCatalog(search, selectedCategory);
    document.getElementById('browse-skills')?.scrollIntoView({ behavior: 'smooth' });
  };

  const categories = ['All', ...(catalog?.categories || ['Programming', 'Data Analytics', 'Web Development', 'Design', 'Media', 'Communication', 'Leadership'])];

  return (
    <div>
      {/* Crisp Modern EdTech Hero with Instant Search */}
      <section className="border-b bg-white" style={{ borderColor: 'var(--border)' }}>
        <div className="mx-auto grid max-w-[1380px] grid-cols-1 items-center gap-10 px-4 py-12 md:px-6 lg:grid-cols-12 lg:py-16">
          <div className="lg:col-span-7">
            <span className="edu-badge edu-badge-brand">
              <Repeat2 size={13} />
              Peer-to-peer campus skill exchange
            </span>
            <h1 className="mt-4 font-display text-[36px] font-extrabold leading-[1.08] tracking-[-0.025em] text-[var(--ink)] sm:text-[46px] lg:text-[52px]">
              Learn practical skills from peers who just mastered them.
            </h1>
            <p className="mt-4 max-w-[58ch] text-[17px] leading-[1.6] text-[var(--ink-soft)]">
              Browse live student-led sessions across programming, SQL, design, video editing, and public speaking.
              Join built-in video rooms with a shared Excalidraw whiteboard and real topic-by-topic timelines.
            </p>

            {/* Hero Search Bar */}
            <form onSubmit={handleSearchSubmit} className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:max-w-[560px]">
              <div className="relative flex-1">
                <Search
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Try SQL, Figma, Python, Public Speaking..."
                  className="edu-input min-h-[48px] pl-10 text-[15px]"
                />
              </div>
              <button type="submit" className="edu-btn-primary min-h-[48px] px-6 text-[15px]">
                Search skills
              </button>
            </form>

            {/* Trust strip */}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-soft)]">
                <CheckCircle2 size={15} className="text-[var(--success)]" />
                {catalog?.stats.totalSkills || 15} skills available
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-soft)]">
                <CheckCircle2 size={15} className="text-[var(--success)]" />
                {catalog?.stats.activeSessions || 8} live & recent sessions
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-soft)]">
                <CheckCircle2 size={15} className="text-[var(--success)]" />
                Shared whiteboard included
              </span>
            </div>
          </div>

          {/* Structured Visual Preview Card */}
          <div className="lg:col-span-5">
            <div className="edu-card overflow-hidden">
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <img
                  src="/images/hero-study.jpg"
                  alt="Students collaborating on a peer learning session"
                  className="h-full w-full object-cover"
                />
                <div className="absolute left-3 top-3">
                  <span className="edu-badge bg-white/95 text-[var(--ink)] shadow-sm">
                    Live Room Preview
                  </span>
                </div>
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="edu-badge edu-badge-brand">How sessions work</span>
                  <span className="font-mono-num text-[12px] font-semibold text-[var(--muted)]">
                    No default recording
                  </span>
                </div>
                <p className="mt-2.5 font-display text-[17px] font-bold text-[var(--ink)]">
                  Intro → Live Topics → Sub-topics → Saved Timeline
                </p>
                <p className="mt-1.5 text-[14px] leading-[1.55] text-[var(--muted)]">
                  Rooms open automatically on Intro, nudge the teacher after 5 minutes, and keep each active topic
                  running with a live timer until finished.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/explore" className="edu-btn-primary min-h-[38px] text-[13px]">
                    Browse all sessions
                  </Link>
                  <Link to="/auth?mode=register" className="edu-btn-secondary min-h-[38px] text-[13px]">
                    Join free (+2 credits)
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky-feel Category Filter Bar */}
      <section className="border-b bg-[var(--surface)]" style={{ borderColor: 'var(--border)' }}>
        <div className="no-scrollbar mx-auto flex max-w-[1380px] items-center gap-2 overflow-x-auto px-4 py-3 md:px-6">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 cursor-pointer rounded-full border px-4 py-1.5 text-[13px] font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                  : 'border-[var(--border)] bg-white text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-[1380px] space-y-16 px-4 py-12 md:px-6 md:py-16">
        {/* 1. Browse All Available Skills (Priority #1 on Landing Page!) */}
        <section id="browse-skills">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[24px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[28px]">
                {selectedCategory === 'All' ? 'Explore all skills' : `${selectedCategory} skills`}
              </h2>
              <p className="mt-1 text-[15px] text-[var(--muted)]">
                Pick any skill to see peer mentors, available sessions, open requests, and optional self-checks.
              </p>
            </div>
            <Link
              to={search.trim() ? `/explore?q=${encodeURIComponent(search.trim())}` : '/explore'}
              className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--brand)] hover:underline"
            >
              View full catalog <ArrowRight size={15} />
            </Link>
          </div>

          {loading ? (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-[310px] animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              ))}
            </div>
          ) : catalog && catalog.skills.length > 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {catalog.skills.slice(0, 8).map((skill) => (
                <SkillCard key={skill.id} skill={skill} />
              ))}
            </div>
          ) : (
            <div className="edu-card mt-6 p-10 text-center">
              <p className="text-[16px] font-medium text-[var(--ink)]">
                No skills matched “{search || selectedCategory}”.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('All');
                  loadCatalog('', 'All');
                }}
                className="edu-btn-secondary mt-4"
              >
                Reset filters
              </button>
            </div>
          )}
        </section>

        {/* 2. Pictorial Live, Upcoming & Featured Peer Sessions */}
        <section id="browse-sessions">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[24px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[28px]">
                Upcoming & recent sessions
              </h2>
              <p className="mt-1 text-[15px] text-[var(--muted)]">
                Real peer sessions with timed topics, whiteboards, and mentor feedback.
              </p>
            </div>
            <Link
              to="/explore?tab=sessions"
              className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--brand)] hover:underline"
            >
              Browse all sessions <ArrowRight size={15} />
            </Link>
          </div>

          {catalog && catalog.sessions.length > 0 && (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {catalog.sessions.slice(0, 8).map((s) => (
                <SessionCard
                  key={s.id}
                  session={s}
                  ctaLabel="View skill & book"
                  ctaTo={`/skills/${s.skillId}`}
                />
              ))}
            </div>
          )}
        </section>

        {/* 3. Featured Mentors Grid */}
        <section id="mentors">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[24px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[28px]">
                Top peer mentors
              </h2>
              <p className="mt-1 text-[15px] text-[var(--muted)]">
                Learn directly from students with verified session ratings and topic histories.
              </p>
            </div>
            <Link
              to="/explore?tab=mentors"
              className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--brand)] hover:underline"
            >
              All mentors <ArrowRight size={15} />
            </Link>
          </div>

          {catalog && (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.mentors.slice(0, 6).map((m) => (
                <Link
                  key={m.id}
                  to={`/passport/${m.id}`}
                  className="edu-card edu-card-interactive flex flex-col p-5 no-underline"
                >
                  <div className="flex items-start gap-4">
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt={m.name} className="h-14 w-14 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[16px] font-bold text-white"
                        style={{ backgroundColor: 'var(--ink)' }}
                      >
                        {initials(m.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate font-display text-[17px] font-bold text-[var(--ink)]">
                          {m.name}
                        </h3>
                        {m.avgRating > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-1 font-mono-num text-[13px] font-semibold text-[var(--amber)]">
                            <Star size={13} fill="currentColor" />
                            {m.avgRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-[var(--muted)]">
                        {m.department} · {m.yearOfStudy}
                      </p>
                      <span className="edu-badge edu-badge-neutral mt-1.5">{m.mentorTier}</span>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[14px] leading-[1.5] text-[var(--ink-soft)]">
                    {m.bio}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                    {m.teachSkills.slice(0, 3).map((sk) => (
                      <span key={sk.id} className="edu-badge edu-badge-brand">
                        {sk.name}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 4. Open Learning Requests Strip */}
        {catalog && catalog.openRequests.length > 0 && (
          <section className="edu-card p-6 md:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[22px] font-extrabold text-[var(--ink)]">
                  Open learning requests
                </h2>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Have expertise in these topics? Offer a session and earn teaching credits.
                </p>
              </div>
              <Link to="/requests" className="edu-btn-secondary min-h-[38px]">
                View all requests
              </Link>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {catalog.openRequests.slice(0, 3).map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col rounded-lg border bg-[var(--bg)] p-4"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="edu-badge edu-badge-brand">{r.skillName}</span>
                    <span className={`edu-badge ${r.urgency === 'High' ? 'edu-badge-danger' : 'edu-badge-neutral'}`}>
                      {r.urgency}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-display text-[15px] font-bold text-[var(--ink)]">
                    {r.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[13px] text-[var(--muted)]">{r.description}</p>
                  <div className="mt-auto flex items-center justify-between pt-4 text-[12px] text-[var(--muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {r.preferredWindow}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('/requests')}
                      className="cursor-pointer bg-transparent font-semibold text-[var(--brand)] hover:underline"
                    >
                      Offer help →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Crisp CTA Banner */}
        <section
          className="flex flex-col justify-between gap-6 rounded-2xl px-6 py-10 text-white md:flex-row md:items-center md:px-10"
          style={{ backgroundColor: 'var(--ink)' }}
        >
          <div>
            <h2 className="font-display text-[24px] font-extrabold tracking-[-0.02em] md:text-[30px]">
              Ready to trade a skill or find your loop?
            </h2>
            <p className="mt-2 max-w-[56ch] text-[15px] text-white/80">
              Start by listing what you can teach and what you want to learn. Our graph matcher spots direct 2-way swaps
              and 3-peer learning circles automatically.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link to="/auth?mode=register" className="edu-btn-primary">
              Create free profile
            </Link>
            <Link
              to="/auth"
              className="inline-flex items-center justify-center rounded-lg border border-white/30 px-4 py-2 text-[14px] font-semibold text-white hover:bg-white/10"
            >
              Sign in
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
