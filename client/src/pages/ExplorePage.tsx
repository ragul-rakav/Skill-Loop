import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Star } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { SkillCard } from '../components/SkillCard';
import { SessionCard } from '../components/SessionCard';
import { initials, type CatalogPayload } from '../types';

export function ExplorePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const initialQ = searchParams.get('q') || '';
  const initialCat = searchParams.get('category') || 'All';
  const initialTab = (searchParams.get('tab') as 'all' | 'skills' | 'sessions' | 'mentors') || 'all';

  const [query, setQuery] = useState(initialQ);
  const [category, setCategory] = useState(initialCat);
  const [tab, setTab] = useState<'all' | 'skills' | 'sessions' | 'mentors'>(initialTab);

  const fetchCatalog = (q: string, cat: string) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (cat !== 'All') params.set('category', cat);
    api<CatalogPayload>(`/catalog?${params.toString()}`)
      .then(setCatalog)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const q = searchParams.get('q') || '';
    const cat = searchParams.get('category') || 'All';
    setQuery(q);
    setCategory(cat);
    fetchCatalog(q, cat);
  }, [searchParams]);

  const applyFilter = (q: string, cat: string, nextTab = tab) => {
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (cat !== 'All') next.set('category', cat);
    if (nextTab !== 'all') next.set('tab', nextTab);
    setSearchParams(next);
  };

  const categories = ['All', ...(catalog?.categories || ['Programming', 'Data Analytics', 'Web Development', 'Design', 'Media', 'Communication', 'Leadership'])];

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 md:px-6">
      {/* Header & Search */}
      <div className="edu-card p-6 md:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <h1 className="font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
              Explore skills & sessions
            </h1>
            <p className="mt-1.5 text-[15px] text-[var(--muted)]">
              Search across every skill, live session, and peer mentor on campus.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilter(query, category);
            }}
            className="flex w-full max-w-[480px] gap-2"
          >
            <div className="relative flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search SQL, React, Figma, Video Editing..."
                className="edu-input pl-9"
              />
            </div>
            <button type="submit" className="edu-btn-primary">Search</button>
          </form>
        </div>

        {/* Category Chips */}
        <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => applyFilter(query, cat)}
              className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                category === cat
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-soft)] hover:border-[var(--ink)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Result Type Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          {([
            ['all', 'All results'],
            ['skills', `Skills (${catalog?.skills.length || 0})`],
            ['sessions', `Sessions (${catalog?.sessions.length || 0})`],
            ['mentors', `Mentors (${catalog?.mentors.length || 0})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                applyFilter(query, category, key);
              }}
              className={`cursor-pointer rounded-lg px-3.5 py-2 text-[14px] font-semibold transition-colors ${
                tab === key
                  ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-[300px] animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          ))}
        </div>
      ) : (
        <div className="mt-10 space-y-12">
          {(tab === 'all' || tab === 'skills') && catalog && (
            <section>
              <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">
                Skills ({catalog.skills.length})
              </h2>
              {catalog.skills.length === 0 ? (
                <p className="mt-3 text-[15px] text-[var(--muted)]">No skills match your search.</p>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {catalog.skills.map((s) => (
                    <SkillCard key={s.id} skill={s} />
                  ))}
                </div>
              )}
            </section>
          )}

          {(tab === 'all' || tab === 'sessions') && catalog && (
            <section>
              <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">
                Sessions ({catalog.sessions.length})
              </h2>
              {catalog.sessions.length === 0 ? (
                <p className="mt-3 text-[15px] text-[var(--muted)]">No sessions match your search.</p>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {catalog.sessions.map((s) => (
                    <SessionCard
                      key={s.id}
                      session={s}
                      isAdmin={user?.role === 'admin'}
                      onAdminDelete={
                        user?.role === 'admin'
                          ? async () => {
                              if (!window.confirm(`Remove session "${s.title}"?`)) return;
                              await api(`/admin/sessions/${s.id}`, { method: 'DELETE' });
                              fetchCatalog(query, category);
                            }
                          : undefined
                      }
                      ctaLabel="Explore skill"
                      ctaTo={`/skills/${s.skillId}`}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {(tab === 'all' || tab === 'mentors') && catalog && (
            <section>
              <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">
                Mentors ({catalog.mentors.length})
              </h2>
              {catalog.mentors.length === 0 ? (
                <p className="mt-3 text-[15px] text-[var(--muted)]">No mentors match your search.</p>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {catalog.mentors.map((m) => (
                    <Link
                      key={m.id}
                      to={`/passport/${m.id}`}
                      className="edu-card edu-card-interactive flex flex-col p-5 no-underline"
                    >
                      <div className="flex items-start gap-4">
                        {m.avatarUrl ? (
                          <img src={m.avatarUrl} alt={m.name} className="h-14 w-14 rounded-full object-cover" />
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
                            <h3 className="truncate font-display text-[17px] font-bold text-[var(--ink)]">{m.name}</h3>
                            {m.avgRating > 0 && (
                              <span className="inline-flex items-center gap-1 font-mono-num text-[13px] font-semibold text-[var(--amber)]">
                                <Star size={13} fill="currentColor" /> {m.avgRating.toFixed(1)}
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] text-[var(--muted)]">{m.department} · {m.yearOfStudy}</p>
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-2 text-[14px] text-[var(--ink-soft)]">{m.bio}</p>
                      <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                        {m.teachSkills.map((sk) => (
                          <span key={sk.id} className="edu-badge edu-badge-brand">{sk.name}</span>
                        ))}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
