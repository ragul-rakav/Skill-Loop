import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import type { AvailabilitySlot, SkillItem, UserProfile } from '../types';

const DAYS: AvailabilitySlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [skillsCatalog, setSkillsCatalog] = useState<SkillItem[]>([]);
  const [name, setName] = useState(user?.name || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [yearOfStudy, setYearOfStudy] = useState(user?.yearOfStudy || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [availability, setAvailability] = useState<AvailabilitySlot[]>(user?.availability || []);
  const [savedMsg, setSavedMsg] = useState('');

  const [role, setRole] = useState<'teach' | 'learn'>('teach');
  const [skillId, setSkillId] = useState('');
  const [customSkillName, setCustomSkillName] = useState('');
  const [level, setLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced' | 'Expert'>('Intermediate');
  const [note, setNote] = useState('');
  const [urgency, setUrgency] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [skillError, setSkillError] = useState('');

  const [slotDay, setSlotDay] = useState<AvailabilitySlot['day']>('Wed');
  const [slotStart, setSlotStart] = useState('15:00');
  const [slotEnd, setSlotEnd] = useState('17:00');

  useEffect(() => {
    api<{ skills: SkillItem[] }>('/skills').then((res) => {
      setSkillsCatalog(res.skills);
      if (res.skills[0]) setSkillId(res.skills[0].id);
    });
  }, []);

  if (!user) return null;
  const teachSkills = user.skills.filter((s) => s.role === 'teach');
  const learnSkills = user.skills.filter((s) => s.role === 'learn');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api<{ user: UserProfile }>('/profile', {
      method: 'PUT',
      body: JSON.stringify({ name, department, yearOfStudy, bio, availability }),
    });
    setUser(res.user);
    setSavedMsg('Saved!');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const addSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSkillError('');
    try {
      const res = await api<{ user: UserProfile }>('/profile/skills', {
        method: 'POST',
        body: JSON.stringify(
          customSkillName.trim()
            ? { customSkillName: customSkillName.trim(), customCategory: 'General', role, level, note, urgency }
            : { skillId, role, level, note, urgency }
        ),
      });
      setUser(res.user);
      setCustomSkillName('');
      setNote('');
    } catch (err) {
      setSkillError((err as Error).message);
    }
  };

  const removeSkill = async (id: string) => {
    const res = await api<{ user: UserProfile }>(`/profile/skills/${id}`, { method: 'DELETE' });
    setUser(res.user);
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
            Profile & Skills
          </h1>
          <p className="mt-1 text-[15px] text-[var(--muted)]">
            {user.mentorTier} · Keep your teaching expertise and learning goals updated for better matches.
          </p>
        </div>
        <Link to={`/passport/${user.id}`} className="edu-btn-secondary self-start md:self-auto">
          Preview Skill Passport
        </Link>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-12">
        <form onSubmit={saveProfile} className="edu-card space-y-5 p-6 lg:col-span-6">
          <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">Student details</h2>
          <div>
            <label className="edu-label" htmlFor="pf-name">Full name</label>
            <input id="pf-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="edu-input" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="edu-label" htmlFor="pf-dept">Department</label>
              <input id="pf-dept" type="text" value={department} onChange={(e) => setDepartment(e.target.value)} className="edu-input" />
            </div>
            <div>
              <label className="edu-label" htmlFor="pf-year">Year of study</label>
              <input id="pf-year" type="text" value={yearOfStudy} onChange={(e) => setYearOfStudy(e.target.value)} className="edu-input" />
            </div>
          </div>
          <div>
            <label className="edu-label" htmlFor="pf-bio">Bio</label>
            <textarea id="pf-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="edu-input" />
          </div>

          <div className="border-t pt-5" style={{ borderColor: 'var(--border)' }}>
            <p className="edu-label">Weekly availability</p>
            <ul className="mb-3 space-y-2">
              {availability.map((slot, idx) => (
                <li key={`${slot.day}-${slot.start}-${idx}`} className="flex items-center justify-between rounded-lg bg-[var(--bg)] px-3 py-2 text-[14px]">
                  <span className="font-mono-num">{slot.day} · {slot.start} – {slot.end}</span>
                  <button type="button" onClick={() => setAvailability((prev) => prev.filter((_, i) => i !== idx))} className="cursor-pointer bg-transparent p-1 text-[var(--muted)] hover:text-[var(--danger)]">
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <select value={slotDay} onChange={(e) => setSlotDay(e.target.value as AvailabilitySlot['day'])} className="edu-input w-24">
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input type="time" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} className="edu-input w-32" />
              <input type="time" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} className="edu-input w-32" />
              <button type="button" onClick={() => setAvailability((p) => [...p, { day: slotDay, start: slotStart, end: slotEnd }])} className="edu-btn-secondary">
                Add
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="edu-btn-primary">Save profile</button>
            {savedMsg && <span className="text-[14px] font-medium text-[var(--success)]">{savedMsg}</span>}
          </div>
        </form>

        <div className="space-y-6 lg:col-span-6">
          <form onSubmit={addSkill} className="edu-card space-y-4 p-6">
            <h2 className="font-display text-[20px] font-bold text-[var(--ink)]">Add a skill</h2>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-muted)] p-1">
              <button type="button" onClick={() => setRole('teach')} className={`cursor-pointer rounded-md py-2 text-[14px] font-semibold ${role === 'teach' ? 'bg-white shadow-sm' : 'text-[var(--muted)]'}`}>
                Can teach
              </button>
              <button type="button" onClick={() => setRole('learn')} className={`cursor-pointer rounded-md py-2 text-[14px] font-semibold ${role === 'learn' ? 'bg-white shadow-sm' : 'text-[var(--muted)]'}`}>
                Want to learn
              </button>
            </div>
            <div>
              <label className="edu-label" htmlFor="ps-sel">Skill catalog</label>
              <select id="ps-sel" value={skillId} onChange={(e) => setSkillId(e.target.value)} className="edu-input">
                {skillsCatalog.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
              </select>
            </div>
            <div>
              <label className="edu-label" htmlFor="ps-cust">Or custom skill</label>
              <input id="ps-cust" type="text" value={customSkillName} onChange={(e) => setCustomSkillName(e.target.value)} className="edu-input" placeholder="e.g. Blender Shaders" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="edu-label" htmlFor="ps-lvl">Level</label>
                <select id="ps-lvl" value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="edu-input">
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Expert">Expert</option>
                </select>
              </div>
              {role === 'learn' && (
                <div>
                  <label className="edu-label" htmlFor="ps-urg">Urgency</label>
                  <select id="ps-urg" value={urgency} onChange={(e) => setUrgency(e.target.value as typeof urgency)} className="edu-input">
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="edu-label" htmlFor="ps-note">{role === 'teach' ? 'Experience note' : 'Learning goal'}</label>
              <input id="ps-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} className="edu-input" />
            </div>
            {skillError && <p className="text-[14px] text-[var(--danger)]">{skillError}</p>}
            <button type="submit" className="edu-btn-primary">Add skill</button>
          </form>

          <div className="edu-card p-6">
            <h3 className="font-display text-[17px] font-bold text-[var(--ink)]">Can teach ({teachSkills.length})</h3>
            <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>
              {teachSkills.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <Link to={`/skills/${s.skillId}`} className="font-semibold text-[var(--ink)] hover:text-[var(--brand)]">{s.name}</Link>
                    <span className="edu-badge edu-badge-success ml-2">{s.level}</span>
                    {s.note && <p className="mt-0.5 text-[13px] text-[var(--muted)]">{s.note}</p>}
                  </div>
                  <button type="button" onClick={() => removeSkill(s.id)} className="cursor-pointer bg-transparent p-1 text-[var(--muted)] hover:text-[var(--danger)]">
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="edu-card p-6">
            <h3 className="font-display text-[17px] font-bold text-[var(--ink)]">Want to learn ({learnSkills.length})</h3>
            <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>
              {learnSkills.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <Link to={`/skills/${s.skillId}`} className="font-semibold text-[var(--ink)] hover:text-[var(--brand)]">{s.name}</Link>
                    <span className="edu-badge edu-badge-brand ml-2">{s.level}</span>
                    {s.note && <p className="mt-0.5 text-[13px] text-[var(--muted)]">{s.note}</p>}
                  </div>
                  <button type="button" onClick={() => removeSkill(s.id)} className="cursor-pointer bg-transparent p-1 text-[var(--muted)] hover:text-[var(--danger)]">
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
