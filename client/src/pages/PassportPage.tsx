import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Star } from 'lucide-react';
import { api } from '../api';
import { formatDuration, initials, type UserSkill } from '../types';

interface PassportData {
  id: string;
  name: string;
  department: string;
  yearOfStudy: string;
  bio: string;
  avatarUrl: string | null;
  avgRating: number;
  reviewCount: number;
  completedTaught: number;
  completedLearned: number;
  mentorTier: string;
  skills: UserSkill[];
  reviews: Array<{ id: string; rating: number; tags: string[]; comment: string; reviewerName: string; skillName: string }>;
  learnedTopics: Array<{ title: string; durationSeconds: number; skillName: string }>;
  quizSummary: Array<{ skillId: string; skillName: string; bestScore: number; attempts: number; mastery: string }>;
}

export function PassportPage() {
  const { userId } = useParams();
  const [passport, setPassport] = useState<PassportData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    api<{ passport: PassportData }>(`/passport/${userId}`)
      .then((res) => setPassport(res.passport))
      .catch((err) => setError((err as Error).message));
  }, [userId]);

  if (error) return <div className="mx-auto max-w-[1200px] px-4 py-16 text-[var(--danger)]">{error}</div>;
  if (!passport) return <div className="mx-auto max-w-[1200px] px-4 py-16"><div className="h-44 animate-pulse rounded-xl bg-[var(--surface-muted)]" /></div>;

  const teach = passport.skills.filter((s) => s.role === 'teach');
  const learn = passport.skills.filter((s) => s.role === 'learn');

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 md:px-6 md:py-10">
      <section className="edu-card p-6 md:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          {passport.avatarUrl ? (
            <img src={passport.avatarUrl} alt={passport.name} className="h-28 w-28 shrink-0 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl text-[32px] font-bold text-white" style={{ backgroundColor: 'var(--ink)' }}>
              {initials(passport.name)}
            </div>
          )}
          <div className="flex-1">
            <span className="edu-badge edu-badge-brand">Verified Skill Passport · {passport.mentorTier}</span>
            <h1 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[36px]">
              {passport.name}
            </h1>
            <p className="text-[15px] text-[var(--muted)]">{passport.department} · {passport.yearOfStudy}</p>
            <p className="mt-3 max-w-[65ch] text-[15px] leading-[1.6] text-[var(--ink-soft)]">{passport.bio}</p>

            <div className="mt-5 flex flex-wrap gap-6 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <div><p className="text-[12px] font-semibold text-[var(--muted)]">Taught</p><p className="font-mono-num text-[20px] font-bold">{passport.completedTaught}</p></div>
              <div><p className="text-[12px] font-semibold text-[var(--muted)]">Learned</p><p className="font-mono-num text-[20px] font-bold">{passport.completedLearned}</p></div>
              <div><p className="text-[12px] font-semibold text-[var(--muted)]">Rating</p><p className="font-mono-num inline-flex items-center gap-1 text-[20px] font-bold text-[var(--amber)]">{passport.avgRating > 0 ? <><Star size={16} fill="currentColor" />{passport.avgRating.toFixed(1)}</> : 'New'}</p></div>
            </div>
          </div>
          <Link to={`/matches?q=${encodeURIComponent(passport.name)}`} className="edu-btn-primary self-start">
            Request session
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="edu-card p-6">
          <h2 className="font-display text-[19px] font-bold text-[var(--ink)]">Teaching expertise ({teach.length})</h2>
          <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
            {teach.map((s) => (
              <li key={s.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/skills/${s.skillId}`} className="font-semibold text-[var(--ink)] hover:text-[var(--brand)]">{s.name}</Link>
                  <span className="edu-badge edu-badge-success">{s.level}</span>
                </div>
                {s.note && <p className="mt-1 text-[13px] text-[var(--muted)]">{s.note}</p>}
              </li>
            ))}
          </ul>
        </section>

        <section className="edu-card p-6">
          <h2 className="font-display text-[19px] font-bold text-[var(--ink)]">Currently learning ({learn.length})</h2>
          <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
            {learn.map((s) => (
              <li key={s.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/skills/${s.skillId}`} className="font-semibold text-[var(--ink)] hover:text-[var(--brand)]">{s.name}</Link>
                  <span className="edu-badge edu-badge-brand">{s.level}</span>
                </div>
                {s.note && <p className="mt-1 text-[13px] text-[var(--muted)]">{s.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {passport.learnedTopics.length > 0 && (
        <section className="edu-card p-6">
          <h2 className="font-display text-[19px] font-bold text-[var(--ink)]">Verified topics studied live</h2>
          <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
            {passport.learnedTopics.map((t, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-3 text-[14px]">
                <span className="inline-flex items-center gap-2"><CheckCircle2 size={15} className="text-[var(--success)]" /><strong>{t.title}</strong><span className="text-[var(--muted)]">({t.skillName})</span></span>
                <span className="font-mono-num text-[13px] text-[var(--muted)]">{formatDuration(t.durationSeconds)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {passport.reviews.length > 0 && (
        <section className="edu-card p-6">
          <h2 className="font-display text-[19px] font-bold text-[var(--ink)]">Peer feedback</h2>
          <div className="mt-4 space-y-4">
            {passport.reviews.map((r) => (
              <blockquote key={r.id} className="rounded-lg bg-[var(--bg)] p-4">
                <p className="text-[15px] font-medium text-[var(--ink)]">“{r.comment}”</p>
                <footer className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-[var(--muted)]">
                  <span>{r.reviewerName}</span>·<span>{r.skillName}</span>·
                  <span className="font-mono-num font-semibold text-[var(--amber)]">{r.rating}/5</span>
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
