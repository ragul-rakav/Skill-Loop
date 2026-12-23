import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, Repeat2, Search, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../auth';
import { initials } from '../types';

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  // Hide global navbar inside live fullscreen focus room
  const isRoomRoute = /^\/sessions\/[^/]+\/room/.test(location.pathname);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
    setMenuOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate('/');
  };

  const links = user
    ? user.role === 'admin'
      ? [
          { label: 'Moderation', to: '/admin' },
          { label: 'Users', to: '/admin/users' },
          { label: 'Explore', to: '/explore' },
          { label: 'Requests', to: '/requests' },
        ]
      : [
          { label: 'Explore', to: '/explore' },
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Sessions', to: '/sessions' },
          { label: 'Loops', to: '/matches' },
          { label: 'Requests', to: '/requests' },
        ]
    : [
        { label: 'Explore', to: '/explore' },
        { label: 'Requests', to: '/requests' },
      ];

  const isActive = (to: string) =>
    to === '/admin' ? location.pathname === '/admin' : location.pathname === to || (to !== '/' && location.pathname.startsWith(`${to}/`));

  if (isRoomRoute) return null;

  return (
    <>
      <header
        className="sticky top-0 z-40 h-[66px] border-b bg-white/95 backdrop-blur-sm"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="mx-auto flex h-full max-w-[1380px] items-center gap-4 px-4 md:gap-5 md:px-6">
          <Link to={user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/'} className="flex shrink-0 items-center gap-2 no-underline">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ backgroundColor: 'var(--brand)' }}>
              <Repeat2 size={18} strokeWidth={2.4} />
            </span>
            <span className="font-display text-[19px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
              SkillLoop
            </span>
          </Link>

          <form onSubmit={handleSearch} className="relative hidden max-w-[340px] flex-1 md:block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search skills or mentors..."
              aria-label="Search skills or mentors"
              className="edu-input min-h-[38px] rounded-full bg-[var(--bg)] pl-9 pr-4 text-[13px]"
            />
          </form>

          <nav className="ml-auto hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {links.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[14px] font-semibold transition-colors ${
                  isActive(item.to)
                    ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'text-[var(--ink-soft)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {item.to === '/admin' && <ShieldCheck size={15} />}
                {item.label}
              </Link>
            ))}

            {user ? (
              <div className="ml-3 flex items-center gap-2.5 border-l pl-4" style={{ borderColor: 'var(--border)' }}>
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2.5 transition-colors hover:bg-[var(--surface-muted)]"
                  title="Profile, skills & quizzes"
                >
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: user.role === 'admin' ? '#B3471E' : 'var(--ink)' }}>
                      {initials(user.name)}
                    </span>
                  )}
                  <span className="max-w-[90px] truncate text-[14px] font-semibold text-[var(--ink)]">
                    {user.name.split(' ')[0]}
                  </span>
                </Link>
                {user.role !== 'admin' && (
                  <span className="font-mono-num rounded-md bg-[var(--surface-muted)] px-2 py-1 text-[12px] font-semibold text-[var(--ink-soft)]">
                    {user.creditBalance.toFixed(1)} cr
                  </span>
                )}
                <button type="button" onClick={handleLogout} className="edu-btn-ghost px-2.5 text-[13px]">
                  Log out
                </button>
              </div>
            ) : (
              <div className="ml-3 flex items-center gap-2 border-l pl-4" style={{ borderColor: 'var(--border)' }}>
                <Link to="/auth" className="edu-btn-secondary min-h-[36px] px-3.5 py-1">Log in</Link>
                <Link to="/auth?mode=register" className="edu-btn-primary min-h-[36px] px-3.5 py-1">Join free</Link>
              </div>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-2 lg:hidden">
            <Link to="/explore" className="edu-btn-ghost px-2 md:hidden" aria-label="Search"><Search size={18} /></Link>
            <button type="button" onClick={() => setMenuOpen(true)} className="edu-btn-secondary min-h-[36px] px-3 py-1" aria-label="Open menu">
              <Menu size={18} />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex flex-col bg-white p-5 lg:hidden"
          >
            <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--border)' }}>
              <span className="font-display text-[20px] font-extrabold">SkillLoop</span>
              <button type="button" onClick={() => setMenuOpen(false)} className="edu-btn-ghost px-2"><X size={20} /></button>
            </div>
            <form onSubmit={handleSearch} className="relative mt-4">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search skills or mentors..." className="edu-input pl-9" />
            </form>
            <div className="mt-5 flex flex-col gap-1">
              {links.map((item) => (
                <Link key={item.to} to={item.to} onClick={() => setMenuOpen(false)} className={`rounded-lg px-3.5 py-2.5 text-[15px] font-semibold ${isActive(item.to) ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'text-[var(--ink)] hover:bg-[var(--surface-muted)]'}`}>
                  {item.label}
                </Link>
              ))}
              {user && (
                <>
                  <Link to="/quizzes" onClick={() => setMenuOpen(false)} className="rounded-lg px-3.5 py-2.5 text-[15px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)]">Self-check quizzes</Link>
                  <Link to="/profile" onClick={() => setMenuOpen(false)} className="rounded-lg px-3.5 py-2.5 text-[15px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)]">Profile & Skills</Link>
                </>
              )}
            </div>
            <div className="mt-auto border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              {user ? (
                <button type="button" onClick={handleLogout} className="edu-btn-secondary w-full">Log out ({user.name.split(' ')[0]})</button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/auth" onClick={() => setMenuOpen(false)} className="edu-btn-secondary">Log in</Link>
                  <Link to="/auth?mode=register" onClick={() => setMenuOpen(false)} className="edu-btn-primary">Join free</Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
