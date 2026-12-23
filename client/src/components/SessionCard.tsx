import { Link } from 'react-router-dom';
import { Clock, Flag, Star, Trash2, Users } from 'lucide-react';
import { formatDuration, formatShortDate, initials } from '../types';
import { CourseCover } from './CourseCover';

export interface SessionCardData {
  id: string;
  title: string;
  goal?: string;
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  scheduledAt: string;
  durationMins: number;
  actualDurationSeconds?: number;
  skillId: string;
  skillSlug?: string;
  skillName: string;
  skillCategory: string;
  teacherName: string;
  teacherAvatar: string | null;
  learnerName?: string;
  learnerCount?: number;
  maxLearners?: number;
  isEnrolled?: boolean;
  topicCount?: number;
  rating?: number;
  mentorTier?: string;
  isSample?: boolean;
  creditHold?: boolean;
  hasReported?: boolean;
  preferenceMatch?: 'exact' | 'category' | 'none';
}

interface SessionCardProps {
  session: SessionCardData;
  isParticipant?: boolean;
  isTeacher?: boolean;
  isAdmin?: boolean;
  onJoin?: () => void;
  onAdminDelete?: () => void;
  onRate?: () => void;
  onReport?: () => void;
  onCancel?: () => void;
  onViewTimeline?: () => void;
  hasFeedback?: boolean;
  ctaLabel?: string;
  ctaTo?: string;
}

export function SessionCard({
  session,
  isParticipant = false,
  isTeacher = false,
  isAdmin = false,
  onJoin,
  onAdminDelete,
  onRate,
  onReport,
  onCancel,
  onViewTimeline,
  hasFeedback = false,
  ctaLabel,
  ctaTo,
}: SessionCardProps) {
  const seatFull = (session.learnerCount || 1) >= (session.maxLearners || 10);

  const statusBadge =
    session.status === 'live' ? (
      <span className="edu-badge bg-[#B42318] text-white">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live
      </span>
    ) : session.status === 'scheduled' ? (
      <span className="edu-badge bg-white/95 text-[var(--ink)] shadow-sm">Upcoming</span>
    ) : session.status === 'completed' ? (
      <span className="edu-badge bg-[#166534] text-white">Completed</span>
    ) : (
      <span className="edu-badge edu-badge-neutral">Cancelled</span>
    );

  const primaryLink = ctaTo || (isParticipant ? `/sessions/${session.id}/room` : `/skills/${session.skillId}`);
  const primaryText =
    ctaLabel ||
    (isParticipant
      ? session.status === 'live'
        ? 'Join live room'
        : session.status === 'scheduled'
          ? 'Enter room'
          : 'Open room'
      : 'Explore skill');

  return (
    <article className="edu-card edu-card-interactive flex h-full flex-col overflow-hidden">
      <Link to={primaryLink} className="group relative block h-[126px] w-full overflow-hidden">
        <CourseCover
          skillKey={session.skillSlug || session.skillName}
          category={session.skillCategory}
          compact
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
          {statusBadge}
          {session.isSample && <span className="edu-badge bg-[#B45309] text-white">Sample</span>}
          {session.preferenceMatch === 'exact' && (
            <span className="edu-badge bg-white text-[var(--ink)] shadow-sm">For your goal</span>
          )}
        </div>
        <div className="absolute bottom-2.5 right-2.5 rounded-md bg-black/55 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-white">
          {session.status === 'completed' && session.actualDurationSeconds
            ? formatDuration(session.actualDurationSeconds)
            : `${session.durationMins} min`}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <Link to={`/skills/${session.skillId}`} className="edu-badge edu-badge-brand no-underline">
            {session.skillName}
          </Link>
          {session.rating && session.rating > 0 ? (
            <span className="inline-flex items-center gap-1 font-mono-num text-[12px] font-bold text-[var(--amber)]">
              <Star size={12} fill="currentColor" /> {session.rating.toFixed(1)}
            </span>
          ) : null}
        </div>

        <Link to={primaryLink} className="mt-2 no-underline">
          <h3 className="font-display line-clamp-2 text-[16px] font-bold leading-[1.32] text-[var(--ink)] hover:text-[var(--brand)]">
            {session.title}
          </h3>
        </Link>

        <div className="mt-3 flex items-center gap-2">
          {session.teacherAvatar ? (
            <img src={session.teacherAvatar} alt={session.teacherName} className="h-6 w-6 rounded-full object-cover" />
          ) : (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--ink)' }}>
              {initials(session.teacherName)}
            </span>
          )}
          <span className="truncate text-[13px] font-medium text-[var(--ink-soft)]">
            {session.teacherName}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} /> {formatShortDate(session.scheduledAt)}
          </span>
          <span className="inline-flex items-center gap-1 font-mono-num">
            <Users size={12} /> {session.learnerCount || 1}/{session.maxLearners || 10}
          </span>
          {session.creditHold && <span className="edu-badge edu-badge-danger">Held</span>}
        </div>

        <div className="mt-auto space-y-2 border-t pt-3 mt-3.5" style={{ borderColor: 'var(--border)' }}>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <>
                <Link to={`/skills/${session.skillId}`} className="edu-btn-secondary min-h-[34px] flex-1 py-1 text-[12px]">
                  Inspect skill
                </Link>
                {onAdminDelete && (
                  <button
                    type="button"
                    onClick={onAdminDelete}
                    className="edu-btn-secondary min-h-[34px] border-[var(--danger)]/40 px-2.5 text-[12px] text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </>
            ) : onJoin && !isParticipant && (session.status === 'scheduled' || session.status === 'live') ? (
              <button
                type="button"
                onClick={onJoin}
                disabled={seatFull}
                className="edu-btn-primary min-h-[34px] flex-1 py-1 text-[12px]"
              >
                {seatFull ? 'Class full (10/10)' : `Join class (${session.learnerCount || 1}/${session.maxLearners || 10})`}
              </button>
            ) : session.status === 'completed' && isParticipant && onViewTimeline ? (
              <button type="button" onClick={onViewTimeline} className="edu-btn-secondary min-h-[34px] flex-1 py-1 text-[12px]">
                Timeline
              </button>
            ) : (
              <Link to={primaryLink} className="edu-btn-primary min-h-[34px] flex-1 py-1 text-[12px]">
                {primaryText}
              </Link>
            )}

            {!isAdmin && session.status === 'completed' && isParticipant && !isTeacher && !hasFeedback && onRate && (
              <button type="button" onClick={onRate} className="edu-btn-primary min-h-[34px] flex-1 py-1 text-[12px]">
                <Star size={12} fill="currentColor" /> Rate
              </button>
            )}

            {!isAdmin && session.status === 'scheduled' && isParticipant && onCancel && (
              <button type="button" onClick={onCancel} className="edu-btn-ghost min-h-[34px] px-2 text-[12px] text-[var(--danger)]">
                Cancel
              </button>
            )}
          </div>

          {!isAdmin && isParticipant && (session.status === 'live' || session.status === 'completed') && onReport && (
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[var(--muted)]">{hasFeedback ? 'Rated' : ''}</span>
              {session.hasReported ? (
                <span className="font-semibold text-[var(--muted)]">Reported</span>
              ) : (
                <button
                  type="button"
                  onClick={onReport}
                  className="inline-flex cursor-pointer items-center gap-1 bg-transparent p-0 font-semibold text-[var(--muted)] hover:text-[var(--danger)]"
                >
                  <Flag size={11} /> Report
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
