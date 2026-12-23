import { Link } from 'react-router-dom';
import { BookOpen, CheckCircle2, Users } from 'lucide-react';
import { initials, type CatalogSkill } from '../types';
import { CourseCover } from './CourseCover';

export function SkillCard({ skill }: { skill: CatalogSkill }) {
  return (
    <Link
      to={`/skills/${skill.id}`}
      className="edu-card edu-card-interactive group flex h-full flex-col overflow-hidden no-underline"
    >
      <div className="relative h-[126px] w-full overflow-hidden">
        <CourseCover
          skillKey={skill.slug || skill.name}
          category={skill.category}
          compact
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-2.5 top-2.5">
          <span className="edu-badge bg-white/95 text-[var(--ink)] shadow-sm">{skill.category}</span>
        </div>
        {skill.hasQuiz && (
          <div className="absolute bottom-2.5 right-2.5">
            <span className="edu-badge bg-[#166534] text-white">
              <CheckCircle2 size={11} /> Quiz
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-[16px] font-bold leading-[1.3] text-[var(--ink)] transition-colors group-hover:text-[var(--brand)]">
          {skill.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-[13px] leading-[1.5] text-[var(--muted)]">
          {skill.summary}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2 text-[12px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--ink-soft)]">
            <Users size={13} /> {skill.mentorCount} {skill.mentorCount === 1 ? 'mentor' : 'mentors'}
          </span>
          <span className="inline-flex items-center gap-1">
            <BookOpen size={13} /> {skill.sessionCount}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between border-t pt-3 mt-3.5" style={{ borderColor: 'var(--border)' }}>
          <div className="flex -space-x-2">
            {skill.topMentors.slice(0, 3).map((m) =>
              m.avatarUrl ? (
                <img key={m.id} src={m.avatarUrl} alt={m.name} className="h-6 w-6 rounded-full border-2 border-white object-cover" />
              ) : (
                <span key={m.id} className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--ink)' }}>
                  {initials(m.name)}
                </span>
              )
            )}
          </div>
          <span className="text-[12px] font-semibold text-[var(--brand)]">
            {skill.openRequestCount > 0 ? `${skill.openRequestCount} req` : 'Explore →'}
          </span>
        </div>
      </div>
    </Link>
  );
}
