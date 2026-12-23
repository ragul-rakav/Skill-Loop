import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import type { UserProfile } from '../types';

export function AuthPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register'>(
    searchParams.get('mode') === 'register' ? 'register' : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('ananya@campus.edu');
  const [password, setPassword] = useState('skillloop123');
  const [department, setDepartment] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload =
        mode === 'login' ? { email, password } : { name, email, password, department, yearOfStudy };
      const res = await api<{ user: UserProfile }>(
        mode === 'login' ? '/auth/login' : '/auth/register',
        { method: 'POST', body: JSON.stringify(payload) }
      );
      setUser(res.user);
      navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demoEmail: string, demoPass = 'skillloop123') => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="mx-auto grid max-w-[1160px] grid-cols-1 gap-8 px-4 py-12 md:px-6 lg:grid-cols-12 lg:py-14">
      <div className="flex flex-col justify-center lg:col-span-5">
        <span className="edu-badge edu-badge-brand w-fit">SkillLoop Campus Exchange</span>
        <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-[var(--ink)] md:text-[38px]">
          {mode === 'login' ? 'Pick up right where you left off.' : 'Learn faster together.'}
        </h1>
        <ul className="mt-5 space-y-2.5 text-[14px] text-[var(--ink-soft)]">
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--success)]" /> Direct 2-way swaps & 3-peer circular loops</li>
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--success)]" /> Fullscreen live whiteboard + topic timeline</li>
          <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-[var(--success)]" /> Moderated reporting & atomic credits</li>
        </ul>

        <div className="edu-card mt-7 p-4 space-y-2.5">
          <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
            Try different experience levels
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => quickFill('ananya@campus.edu')} className="edu-btn-secondary min-h-[34px] px-3 text-[12px]">
              Ananya (Trusted · Sample Rating)
            </button>
            <button type="button" onClick={() => quickFill('marcus@campus.edu')} className="edu-btn-secondary min-h-[34px] px-3 text-[12px]">
              Marcus (Veteran · 10+ taught)
            </button>
            <button type="button" onClick={() => quickFill('neha@campus.edu')} className="edu-btn-secondary min-h-[34px] px-3 text-[12px]">
              Neha (Beginner · wants Python)
            </button>
            <button type="button" onClick={() => quickFill('admin@skillloop.edu', 'admin123')} className="edu-btn-secondary min-h-[34px] border-[var(--brand)]/40 px-3 text-[12px] text-[var(--brand)]">
              <ShieldCheck size={13} /> Admin (admin123)
            </button>
          </div>
        </div>
      </div>

      <div className="lg:col-span-6 lg:col-start-7">
        <div className="edu-card p-6 md:p-8">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-muted)] p-1">
            <button type="button" onClick={() => { setMode('login'); setError(''); }} className={`cursor-pointer rounded-md py-2 text-[14px] font-semibold ${mode === 'login' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'}`}>
              Sign in
            </button>
            <button type="button" onClick={() => { setMode('register'); setEmail(''); setPassword(''); setError(''); }} className={`cursor-pointer rounded-md py-2 text-[14px] font-semibold ${mode === 'register' ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'}`}>
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="edu-label" htmlFor="auth-name">Full name</label>
                <input id="auth-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className="edu-input" placeholder="Your name" />
              </div>
            )}
            <div>
              <label className="edu-label" htmlFor="auth-email">Campus email</label>
              <input id="auth-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="edu-input" />
            </div>
            <div>
              <label className="edu-label" htmlFor="auth-password">Password</label>
              <input id="auth-password" type="password" required minLength={mode === 'register' ? 6 : 1} value={password} onChange={(e) => setPassword(e.target.value)} className="edu-input" />
            </div>
            {mode === 'register' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="edu-label" htmlFor="auth-dept">Department</label>
                  <input id="auth-dept" type="text" value={department} onChange={(e) => setDepartment(e.target.value)} className="edu-input" />
                </div>
                <div>
                  <label className="edu-label" htmlFor="auth-year">Year of study</label>
                  <input id="auth-year" type="text" value={yearOfStudy} onChange={(e) => setYearOfStudy(e.target.value)} className="edu-input" />
                </div>
              </div>
            )}
            {error && <p className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-[14px] font-medium text-[var(--danger)]">{error}</p>}
            <button type="submit" disabled={submitting} className="edu-btn-primary w-full min-h-[44px]">
              {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account (+2 starter credits)'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
