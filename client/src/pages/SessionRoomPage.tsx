import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Square,
  Star,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { VideoCallPane, type RoomPeer } from '../components/VideoCallPane';
import { WhiteboardPane } from '../components/WhiteboardPane';
import { formatClock, formatDuration, type PeerSession, type TimelineNode } from '../types';

function computeClientElapsed(node: TimelineNode, nowMs: number): number {
  if (node.status === 'completed') return Math.max(0, node.durationSeconds);
  const startMs = new Date(node.startedAt).getTime();
  const effectiveEnd = node.status === 'paused' && node.pausedAt ? new Date(node.pausedAt).getTime() : nowMs;
  return Math.max(0, Math.floor((effectiveEnd - startMs) / 1000) - (node.accumulatedPausedSeconds || 0));
}

const REPORT_REASONS = [
  { value: 'no_teaching', label: 'No teaching / stayed on Intro' },
  { value: 'no_show', label: 'Teacher no-show' },
  { value: 'fake_session', label: 'Fake session / credit farming' },
  { value: 'inappropriate', label: 'Inappropriate conduct' },
  { value: 'spam_harassment', label: 'Spam or harassment' },
] as const;

export function SessionRoomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const studioRef = useRef<HTMLDivElement>(null);

  const [session, setSession] = useState<PeerSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tickNow, setTickNow] = useState(Date.now());

  const wsRef = useRef<WebSocket | null>(null);
  const signalBusRef = useRef<((msg: Record<string, unknown>) => void) | null>(null);
  const [members, setMembers] = useState<RoomPeer[]>([]);
  const [remoteSceneEvent, setRemoteSceneEvent] = useState<Record<string, unknown> | null>(null);

  const [focusMode, setFocusMode] = useState(false);
  const [activePane, setActivePane] = useState<'board' | 'call' | 'both'>('board');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [showTopicForm, setShowTopicForm] = useState(false);
  const [topicMode, setTopicMode] = useState<'topic' | 'subtopic'>('topic');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicNote, setTopicNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [nudgeSnoozeUntil, setNudgeSnoozeUntil] = useState(0);
  const [endNotice, setEndNotice] = useState('');

  // Post-leave clean 5-STAR-ONLY Rating Pop-Up (+ subtle Report option below)
  const [showExitRate, setShowExitRate] = useState(false);
  const [exitStars, setExitStars] = useState(0);
  const [exitSubmitting, setExitSubmitting] = useState(false);
  const [exitError, setExitError] = useState('');
  const [showExitReport, setShowExitReport] = useState(false);
  const [repReason, setRepReason] = useState<typeof REPORT_REASONS[number]['value']>('no_teaching');
  const [repDetails, setRepDetails] = useState('');
  const [repConfirm, setRepConfirm] = useState(false);

  const enterBrowserFullscreen = () => {
    try {
      if (studioRef.current && document.fullscreenEnabled && !document.fullscreenElement) {
        studioRef.current.requestFullscreen().catch(() => {});
      }
    } catch { /* ignore */ }
  };

  const exitBrowserFullscreen = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch { /* ignore */ }
  };

  const fetchSession = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api<{ session: PeerSession }>(`/sessions/${id}`);
      setSession(res.session);
      if (res.session.status === 'live') setFocusMode(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchSession(); }, [fetchSession]);
  useEffect(() => {
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!id || !user) return;
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws?sessionId=${encodeURIComponent(id)}`);
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as Record<string, unknown>;
        if (msg.type === 'presence' && Array.isArray(msg.members)) {
          setMembers(msg.members as RoomPeer[]);
        } else if (msg.type === 'timeline:update') {
          fetchSession();
        } else if (msg.type === 'whiteboard:update') {
          setRemoteSceneEvent({ ...msg, _seq: Math.random() });
        } else if (
          msg.type === 'peer:joined' ||
          msg.type === 'peer:left' ||
          String(msg.type || '').startsWith('webrtc:')
        ) {
          signalBusRef.current?.(msg);
        }
      } catch { /* ignore */ }
    };
    const poll = setInterval(fetchSession, 10000);
    return () => { clearInterval(poll); ws.close(); wsRef.current = null; };
  }, [id, user, fetchSession]);

  const isTeacher = session && user ? session.teacherId === user.id : false;
  const remotePeers = useMemo(
    () => members.filter((m) => m.userId !== user?.id),
    [members, user?.id]
  );

  const activeTop = useMemo(
    () => session?.timeline.find((t) => t.status === 'running' || t.status === 'paused') || null,
    [session?.timeline]
  );
  const activeSub = useMemo(
    () => activeTop?.subTopics.find((s) => s.status === 'running' || s.status === 'paused') || null,
    [activeTop]
  );
  const introElapsed = activeTop?.isDefaultIntro ? computeClientElapsed(activeTop, tickNow) : 0;
  const shouldShowIntroNudge =
    isTeacher && session?.status === 'live' && activeTop?.isDefaultIntro && !nudgeDismissed && tickNow >= nudgeSnoozeUntil && introElapsed >= (session.introNudgeSeconds || 300);

  const handleLeaveClick = () => {
    exitBrowserFullscreen();
    if (session && session.status === 'completed' && !isTeacher && !session.feedback && user?.role !== 'admin') {
      setShowExitRate(true);
      setShowExitReport(false);
      return;
    }
    navigate(user?.role === 'admin' ? '/admin' : '/sessions');
  };

  const handleStartSession = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await api<{ session: PeerSession }>(`/sessions/${session.id}/start`, { method: 'POST' });
      setSession(res.session);
      setFocusMode(true);
      setActivePane('board');
      enterBrowserFullscreen();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const handleStartTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !topicTitle.trim()) return;
    setBusy(true);
    try {
      const res = await api<{ session: PeerSession }>(`/sessions/${session.id}/topics`, {
        method: 'POST',
        body: JSON.stringify({
          title: topicTitle.trim(),
          note: topicNote.trim(),
          parentTopicId: topicMode === 'subtopic' && activeTop ? activeTop.id : null,
          finishCurrent: true,
        }),
      });
      setSession(res.session);
      setTopicTitle('');
      setTopicNote('');
      setShowTopicForm(false);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const handleFinishTopic = async (topicId: string) => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await api<{ session: PeerSession }>(`/sessions/${session.id}/topics/${topicId}/finish`, { method: 'POST' });
      setSession(res.session);
      const hasParent = res.session.timeline.some((t) => t.status === 'running' || t.status === 'paused');
      setTopicMode(hasParent ? 'subtopic' : 'topic');
      setShowTopicForm(true);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const handleTogglePause = async (topicId: string) => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await api<{ session: PeerSession }>(`/sessions/${session.id}/topics/${topicId}/toggle-pause`, { method: 'POST' });
      setSession(res.session);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const handleEndSession = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await api<{ session: PeerSession; settlement: { teacherDelta: number; reason?: string } }>(
        `/sessions/${session.id}/end`,
        { method: 'POST' }
      );
      setSession(res.session);
      setFocusMode(false);
      exitBrowserFullscreen();
      refreshUser();
      setEndNotice(
        res.settlement.teacherDelta > 0
          ? `Session completed. +${res.settlement.teacherDelta.toFixed(1)} credits settled.`
          : 'Session completed and timeline saved.'
      );
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const submitExitStars = async () => {
    if (!session || exitStars < 1) return;
    setExitSubmitting(true);
    setExitError('');
    try {
      await api(`/sessions/${session.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: exitStars, tags: [], comment: '', topicsAchieved: [] }),
      });
      refreshUser();
      setShowExitRate(false);
      navigate('/sessions');
    } catch (err) {
      setExitError((err as Error).message);
    } finally {
      setExitSubmitting(false);
    }
  };

  const submitExitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setExitSubmitting(true);
    setExitError('');
    try {
      await api(`/sessions/${session.id}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: repReason, details: repDetails.trim(), confirmParticipated: repConfirm }),
      });
      setShowExitRate(false);
      navigate('/sessions');
    } catch (err) {
      setExitError((err as Error).message);
    } finally {
      setExitSubmitting(false);
    }
  };

  if (loading) return <div className="mx-auto max-w-[1380px] px-4 py-12"><div className="h-96 animate-pulse rounded-xl bg-[var(--surface-muted)]" /></div>;
  if (error || !session || !user) return <div className="mx-auto max-w-[1380px] px-4 py-16"><p className="text-[var(--danger)]">{error || 'Session not found.'}</p><Link to="/sessions" className="edu-btn-secondary mt-4">Back to sessions</Link></div>;

  return (
    <div
      ref={studioRef}
      className={focusMode ? 'fixed inset-0 z-50 flex flex-col overflow-hidden bg-[var(--bg)]' : 'mx-auto max-w-[1440px] space-y-4 px-4 py-5 md:px-6'}
    >
      {/* Compact Studio Top Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-2.5 ${focusMode ? '' : 'rounded-xl border shadow-sm'}`} style={{ borderColor: 'var(--border)' }}>
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={handleLeaveClick} className="edu-btn-ghost min-h-[34px] px-2 text-[13px]">
            <ArrowLeft size={15} /> Leave
          </button>
          <span className={`edu-badge ${session.status === 'live' ? 'bg-[#B42318] text-white' : session.status === 'completed' ? 'edu-badge-success' : 'edu-badge-neutral'}`}>
            {session.status === 'live' ? 'Live' : session.status === 'scheduled' ? 'Waiting' : 'Completed'}
          </span>
          <h1 className="truncate font-display text-[16px] font-bold text-[var(--ink)] md:text-[18px]">{session.title}</h1>
        </div>

        <div className="flex gap-1 rounded-lg bg-[var(--surface-muted)] p-1">
          {([['board', 'Board focus'], ['call', 'Video focus'], ['both', 'Split']] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setActivePane(key)} className={`cursor-pointer rounded-md px-3 py-1 text-[12px] font-semibold ${activePane === key ? 'bg-white text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]'}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="edu-badge edu-badge-neutral font-mono-num">
            <Users size={12} /> {session.learnerCount || 1}/{session.maxLearners || 10}
          </span>
          <button type="button" onClick={() => setSidebarOpen((v) => !v)} className="edu-btn-secondary min-h-[34px] px-2.5 text-[12px]">
            {sidebarOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              if (focusMode) { setFocusMode(false); exitBrowserFullscreen(); }
              else { setFocusMode(true); enterBrowserFullscreen(); }
            }}
            className="edu-btn-secondary min-h-[34px] px-2.5 text-[12px]"
          >
            {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          {session.status === 'scheduled' && isTeacher && (
            <button type="button" onClick={handleStartSession} disabled={busy} className="edu-btn-primary min-h-[34px] px-3 text-[13px]">
              <Play size={14} /> Start live & focus
            </button>
          )}
          {session.status === 'live' && isTeacher && (
            <button type="button" onClick={handleEndSession} disabled={busy} className="edu-btn-secondary min-h-[34px] border-[var(--danger)]/40 px-3 text-[13px] text-[var(--danger)] hover:bg-[var(--danger-soft)]">
              <Square size={13} /> End class
            </button>
          )}
        </div>
      </div>

      {!focusMode && endNotice && (
        <div className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-[14px] font-medium text-[var(--success)]">{endNotice}</div>
      )}

      {shouldShowIntroNudge && (
        <div className="mx-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] px-4 py-2.5">
          <span className="text-[14px] font-semibold">Still on Intro ({formatDuration(introElapsed)}) — ready for your first topic?</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setTopicMode('topic'); setShowTopicForm(true); setSidebarOpen(true); }} className="edu-btn-primary min-h-[32px] px-3 text-[12px]">Start topic</button>
            <button type="button" onClick={() => setNudgeSnoozeUntil(Date.now() + 180_000)} className="edu-btn-secondary min-h-[32px] px-2.5 text-[12px]">Snooze +3m</button>
            <button type="button" onClick={() => setNudgeDismissed(true)} className="edu-btn-ghost min-h-[32px] px-2 text-[12px]">Dismiss</button>
          </div>
        </div>
      )}

      {session.status === 'scheduled' && !focusMode && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="edu-card p-5 lg:col-span-8">
            <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--brand)]">Pre-session overview</p>
            <h2 className="mt-1 font-display text-[19px] font-bold">{session.skillName}</h2>
            <p className="mt-1 text-[14px] text-[var(--ink-soft)]">{session.skillSummary}</p>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {session.overviewBullets.map((b) => (
                <li key={b} className="flex items-start gap-2 text-[13px] text-[var(--ink-soft)]"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[var(--success)]" /> {b}</li>
              ))}
            </ul>
          </section>
          <aside className="edu-card bg-[var(--brand-soft)] p-5 lg:col-span-4" style={{ borderColor: '#E7C8BA' }}>
            <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--brand)]">Class capacity</p>
            <p className="mt-1.5 text-[14px] text-[var(--ink)]">1 teacher can host up to <strong>10 students</strong> live with real WebRTC video conferencing and shared Excalidraw board.</p>
            <p className="mt-2 text-[12px] text-[var(--muted)]">Starting the session opens full-screen focus mode automatically.</p>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className={`grid flex-1 gap-4 ${focusMode ? 'overflow-hidden p-3' : ''} ${sidebarOpen ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
        <div className={`flex flex-col gap-3 overflow-y-auto ${sidebarOpen ? 'xl:col-span-9' : 'w-full'}`}>
          {(activePane === 'call' || activePane === 'both') && (
            <VideoCallPane
              myUserId={user.id}
              myName={user.name}
              myRole={isTeacher ? 'teacher' : 'learner'}
              peers={remotePeers}
              wsRef={wsRef}
              signalBusRef={signalBusRef}
              onLeave={handleLeaveClick}
            />
          )}
          {(activePane === 'board' || activePane === 'both') && (
            <div className="flex-1">
              <WhiteboardPane
                sessionId={session.id}
                initialSnapshot={session.whiteboardSnapshot}
                wsRef={wsRef}
                remoteSceneEvent={remoteSceneEvent}
              />
            </div>
          )}
        </div>

        {sidebarOpen && (
          <aside className="edu-card flex flex-col overflow-y-auto p-4 xl:col-span-3">
            <div className="flex items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">Live timeline</p>
                <h2 className="font-display text-[17px] font-bold">{activeTop ? activeTop.title : session.status === 'completed' ? 'Final timeline' : 'Ready'}</h2>
              </div>
              {activeTop && (
                <span className="font-mono-num rounded-md bg-[var(--brand-soft)] px-2 py-0.5 text-[15px] font-bold text-[var(--brand)]">
                  {formatDuration(computeClientElapsed(activeTop, tickNow))}
                </span>
              )}
            </div>

            {isTeacher && session.status === 'live' && (
              <div className="mt-3 space-y-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                {activeSub && (
                  <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] p-2.5">
                    <div className="flex justify-between text-[12px] font-semibold">
                      <span className="truncate">{activeSub.title}</span>
                      <span className="font-mono-num text-[var(--brand)]">{formatDuration(computeClientElapsed(activeSub, tickNow))}</span>
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <button type="button" onClick={() => handleTogglePause(activeSub.id)} className="edu-btn-secondary min-h-[30px] px-2 text-[12px]">{activeSub.status === 'paused' ? 'Resume' : 'Pause'}</button>
                      <button type="button" onClick={() => handleFinishTopic(activeSub.id)} className="edu-btn-primary min-h-[30px] px-2 text-[12px]">Finish sub</button>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {activeTop && (
                    <>
                      <button type="button" onClick={() => handleTogglePause(activeTop.id)} disabled={busy} className="edu-btn-secondary min-h-[32px] px-2.5 text-[12px]">
                        {activeTop.status === 'paused' ? <Play size={13} /> : <Pause size={13} />} {activeTop.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                      <button type="button" onClick={() => handleFinishTopic(activeTop.id)} disabled={busy} className="edu-btn-primary min-h-[32px] px-2.5 text-[12px]">Finish</button>
                    </>
                  )}
                  {activeTop && !activeTop.isDefaultIntro && (
                    <button type="button" onClick={() => { setTopicMode('subtopic'); setShowTopicForm(true); }} className="edu-btn-secondary min-h-[32px] px-2.5 text-[12px]"><Plus size={13} /> Sub</button>
                  )}
                  <button type="button" onClick={() => { setTopicMode('topic'); setShowTopicForm(true); }} className="edu-btn-secondary min-h-[32px] px-2.5 text-[12px]"><Plus size={13} /> Topic</button>
                </div>
                {showTopicForm && (
                  <form onSubmit={handleStartTopic} className="space-y-2 rounded-lg bg-[var(--bg)] p-2.5">
                    <input type="text" autoFocus required value={topicTitle} onChange={(e) => setTopicTitle(e.target.value)} className="edu-input min-h-[36px] text-[13px]" placeholder={topicMode === 'subtopic' ? 'Sub-topic title...' : 'New topic title...'} />
                    <input type="text" value={topicNote} onChange={(e) => setTopicNote(e.target.value)} className="edu-input min-h-[34px] text-[12px]" placeholder="Optional note" />
                    <div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => setShowTopicForm(false)} className="edu-btn-secondary min-h-[30px] px-2 text-[12px]">Cancel</button>
                      <button type="submit" disabled={busy} className="edu-btn-primary min-h-[30px] px-2.5 text-[12px]">Start</button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="mt-4 flex-1">
              {session.timeline.length === 0 ? (
                <p className="text-[13px] text-[var(--muted)]">Intro starts automatically when live.</p>
              ) : (
                <div className="relative pl-5">
                  <div className="timeline-rail absolute bottom-2 left-[4px] top-2 w-[2px]" />
                  <ul className="space-y-3.5">
                    {session.timeline.map((t) => (
                      <li key={t.id} className="relative">
                        <span className="absolute -left-[20px] top-[5px] h-[10px] w-[10px] rounded-full border-2 border-[var(--brand)]" style={{ backgroundColor: t.status !== 'completed' ? '#FFFFFF' : 'var(--brand)' }} />
                        <div className="flex items-baseline justify-between gap-2 text-[14px]">
                          <span className="font-semibold">{t.title}</span>
                          <span className="font-mono-num text-[12px] text-[var(--muted)]">{formatDuration(computeClientElapsed(t, tickNow))}</span>
                        </div>
                        <p className="font-mono-num text-[11px] text-[var(--muted)]">{formatClock(t.startedAt)}{t.endedAt ? `–${formatClock(t.endedAt)}` : ` · ${t.status}`}</p>
                        {t.subTopics.length > 0 && (
                          <ul className="mt-1 space-y-1 border-l pl-2.5" style={{ borderColor: 'var(--border)' }}>
                            {t.subTopics.map((sub) => (
                              <li key={sub.id} className="flex justify-between text-[12px]">
                                <span>{sub.title}</span>
                                <span className="font-mono-num text-[var(--muted)]">{formatDuration(computeClientElapsed(sub, tickNow))}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {session.status === 'completed' && !isTeacher && !session.feedback && user.role !== 'admin' && (
              <button type="button" onClick={() => setShowExitRate(true)} className="edu-btn-primary mt-4 w-full min-h-[36px] text-[13px]">
                <Star size={14} fill="currentColor" /> Rate this session
              </button>
            )}
          </aside>
        )}
      </div>

      {/* CLEAN 5-STAR-ONLY POP-UP ON LEAVING COMPLETED SESSION (+ Report Option Below) */}
      {showExitRate && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#171614]/65 p-4">
          <div className="edu-card w-full max-w-[400px] p-7 text-center">
            {!showExitReport ? (
              <>
                <h2 className="font-display text-[22px] font-bold text-[var(--ink)]">Rate this session</h2>
                <p className="mt-1 text-[14px] text-[var(--muted)]">{session.teacherName} · {session.skillName}</p>

                <div className="my-6 flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setExitStars(n)}
                      aria-label={`Rate ${n} stars`}
                      className="cursor-pointer rounded-lg bg-transparent p-1.5 transition-transform hover:scale-110"
                    >
                      <Star
                        size={36}
                        className={exitStars >= n ? 'text-[#B45309]' : 'text-[#D6D3D1]'}
                        fill={exitStars >= n ? '#B45309' : 'none'}
                      />
                    </button>
                  ))}
                </div>

                {exitError && <p className="mb-3 text-[13px] text-[var(--danger)]">{exitError}</p>}

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={exitStars < 1 || exitSubmitting}
                    onClick={submitExitStars}
                    className="edu-btn-primary w-full"
                  >
                    {exitSubmitting ? 'Saving...' : 'Submit rating'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowExitRate(false); navigate('/sessions'); }}
                    className="edu-btn-ghost w-full text-[13px]"
                  >
                    Skip for now
                  </button>
                </div>

                <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => { setShowExitReport(true); setExitError(''); }}
                    className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent text-[13px] font-semibold text-[var(--danger)] hover:underline"
                  >
                    <Flag size={13} /> Report an issue with this session
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={submitExitReport} className="space-y-4 text-left">
                <h2 className="font-display text-[19px] font-bold">Report issue</h2>
                <select value={repReason} onChange={(e) => setRepReason(e.target.value as typeof repReason)} className="edu-input">
                  {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
                <textarea rows={3} required minLength={25} value={repDetails} onChange={(e) => setRepDetails(e.target.value)} className="edu-input" placeholder="Describe what happened (min 25 chars)..." />
                <label className="flex cursor-pointer items-start gap-2 text-[12px] text-[var(--ink-soft)]">
                  <input type="checkbox" checked={repConfirm} onChange={(e) => setRepConfirm(e.target.checked)} className="mt-0.5 accent-[var(--brand)]" />
                  I participated in this session and am reporting in good faith.
                </label>
                {exitError && <p className="text-[13px] text-[var(--danger)]">{exitError}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowExitReport(false)} className="edu-btn-secondary">Back</button>
                  <button type="submit" disabled={!repConfirm || repDetails.trim().length < 25 || exitSubmitting} className="edu-btn-primary bg-[var(--danger)] border-[var(--danger)]">
                    Submit report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
