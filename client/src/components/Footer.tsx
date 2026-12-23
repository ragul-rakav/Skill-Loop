import { Link } from 'react-router-dom';
import { Repeat2 } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t bg-white" style={{ borderColor: 'var(--border)' }}>
      <div className="mx-auto grid max-w-[1380px] grid-cols-1 gap-10 px-4 py-12 sm:grid-cols-2 md:px-6 lg:grid-cols-4">
        <div>
          <Link to="/" className="inline-flex items-center gap-2 no-underline">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md text-white"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <Repeat2 size={16} strokeWidth={2.4} />
            </span>
            <span className="font-display text-[17px] font-extrabold text-[var(--ink)]">SkillLoop</span>
          </Link>
          <p className="mt-3 max-w-[30ch] text-[14px] leading-[1.6] text-[var(--muted)]">
            Peer-led skill exchange for students. Learn from classmates, sketch live on shared whiteboards, and track real mastery.
          </p>
        </div>

        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">Explore</h3>
          <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
            <li><Link to="/explore" className="hover:text-[var(--ink)]">All skills catalog</Link></li>
            <li><Link to="/explore?category=Programming" className="hover:text-[var(--ink)]">Programming</Link></li>
            <li><Link to="/explore?category=Data+Analytics" className="hover:text-[var(--ink)]">Data Analytics & SQL</Link></li>
            <li><Link to="/explore?category=Design" className="hover:text-[var(--ink)]">UI/UX & Design</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">Platform</h3>
          <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
            <li><Link to="/matches" className="hover:text-[var(--ink)]">Matches & Skill Loops</Link></li>
            <li><Link to="/requests" className="hover:text-[var(--ink)]">Learning Requests</Link></li>
            <li><Link to="/sessions" className="hover:text-[var(--ink)]">Live Sessions</Link></li>
            <li><Link to="/quizzes" className="hover:text-[var(--ink)]">Self-Check Quizzes</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-[0.06em] text-[var(--ink)]">Built For Peers</h3>
          <p className="mt-3 text-[14px] leading-[1.6] text-[var(--muted)]">
            Live rooms stay private with no default recording. New accounts start with 2 starter credits.
          </p>
          <p className="mt-4 font-mono-num text-[13px] text-[var(--muted)]">© 2026 SkillLoop</p>
        </div>
      </div>
    </footer>
  );
}
