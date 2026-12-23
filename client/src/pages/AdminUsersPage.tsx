import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'student' | 'admin';
  isSuspended: boolean;
  suspendedReason: string;
  department: string;
  yearOfStudy: string;
  completedTaught: number;
  completedLearned: number;
  avgRating: number;
  reportsAgainst: number;
  creditBalance: number;
  mentorTier: string;
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api<{ users: AdminUser[] }>('/admin/overview')
      .then((res) => setUsers(res.users))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (user?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-16">
        <div className="edu-card p-8 text-center">
          <ShieldCheck size={32} className="mx-auto text-[var(--brand)]" />
          <h1 className="mt-3 font-display text-[22px] font-bold">Admin access required</h1>
        </div>
      </div>
    );
  }

  const toggleSuspend = async (u: AdminUser) => {
    const next = !u.isSuspended;
    try {
      await api(`/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          suspended: next,
          reason: next ? 'Suspended during user moderation review.' : '',
        }),
      });
      setNotice(next ? `Suspended ${u.name}.` : `Restored ${u.name}.`);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const filtered = users.filter((u) => {
    if (statusFilter === 'active' && u.isSuspended) return false;
    if (statusFilter === 'suspended' && !u.isSuspended) return false;
    return `${u.name} ${u.email} ${u.department} ${u.mentorTier}`.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <span className="edu-badge edu-badge-brand"><ShieldCheck size={13} /> User Management</span>
          <h1 className="mt-2 font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Campus Users
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            Search students and mentors, review teaching records, and suspend or restore accounts.
          </p>
        </div>
        <Link to="/admin" className="edu-btn-secondary self-start md:self-auto">
          Back to Moderation
        </Link>
      </div>

      {notice && <div className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-[14px] font-medium text-[var(--success)]">{notice}</div>}
      {error && <div className="rounded-lg bg-[var(--danger-soft)] px-4 py-3 text-[14px] font-medium text-[var(--danger)]">{error}</div>}

      <div className="edu-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative w-full max-w-[340px]">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, department..." className="edu-input min-h-[38px] pl-9 text-[13px]" />
        </div>
        <div className="flex gap-1 rounded-lg bg-[var(--surface-muted)] p-1">
          {(['all', 'active', 'suspended'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setStatusFilter(k)} className={`cursor-pointer rounded-md px-3 py-1.5 text-[13px] font-semibold capitalize ${statusFilter === k ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'}`}>
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="edu-card overflow-hidden">
        {loading ? (
          <div className="h-64 animate-pulse bg-[var(--surface-muted)]" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b bg-[var(--bg)] text-[12px] font-bold uppercase tracking-[0.05em] text-[var(--muted)]" style={{ borderColor: 'var(--border)' }}>
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Tier / Experience</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Credits</th>
                  <th className="px-4 py-3">Reports</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-[var(--bg)]/60">
                    <td className="px-4 py-3">
                      <Link to={`/passport/${u.id}`} className="font-semibold text-[var(--ink)] hover:text-[var(--brand)]">
                        {u.name}
                      </Link>
                      {u.role === 'admin' && <span className="edu-badge edu-badge-brand ml-1.5">Admin</span>}
                      <p className="text-[12px] text-[var(--muted)]">{u.email} · {u.department}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="edu-badge edu-badge-neutral">{u.mentorTier}</span>
                      <span className="ml-2 font-mono-num text-[12px] text-[var(--muted)]">{u.completedTaught} taught · {u.completedLearned} learned</span>
                    </td>
                    <td className="px-4 py-3 font-mono-num">{u.avgRating > 0 ? `${u.avgRating.toFixed(1)}/5` : '—'}</td>
                    <td className="px-4 py-3 font-mono-num">{u.creditBalance.toFixed(1)}</td>
                    <td className="px-4 py-3 font-mono-num">
                      <span className={u.reportsAgainst > 0 ? 'font-bold text-[var(--danger)]' : 'text-[var(--muted)]'}>{u.reportsAgainst}</span>
                    </td>
                    <td className="px-4 py-3">
                      {u.isSuspended ? <span className="edu-badge edu-badge-danger">Suspended</span> : <span className="edu-badge edu-badge-success">Active</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.role !== 'admin' && (
                        <button type="button" onClick={() => toggleSuspend(u)} className={`edu-btn-secondary min-h-[32px] px-2.5 text-[12px] ${u.isSuspended ? '' : 'text-[var(--danger)]'}`}>
                          {u.isSuspended ? <><RotateCcw size={13} /> Restore</> : <><Ban size={13} /> Suspend</>}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
