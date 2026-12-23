export interface AvailabilitySlot {
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  start: string;
  end: string;
}

export interface SkillItem {
  id: string;
  name: string;
  slug: string;
  category: string;
  summary: string;
  overviewBullets: string[];
  prepTips: string[];
}

export interface UserSkill {
  id: string;
  skillId: string;
  name: string;
  slug: string;
  category: string;
  role: 'teach' | 'learn';
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
  note: string;
  urgency: 'Low' | 'Medium' | 'High';
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role?: 'student' | 'admin';
  isSuspended?: boolean;
  suspendedReason?: string;
  department: string;
  yearOfStudy: string;
  bio: string;
  timezone: string;
  avatarUrl: string | null;
  availability: AvailabilitySlot[];
  preferredMode: string;
  createdAt: string;
  creditBalance: number;
  avgRating: number;
  reviewCount: number;
  completedTaught: number;
  completedLearned: number;
  mentorTier: string;
  skills: UserSkill[];
}

export interface MatchCandidate {
  userId: string;
  name: string;
  department: string;
  yearOfStudy: string;
  bio: string;
  avatarUrl: string | null;
  avgRating: number;
  reviewCount: number;
  completedTaught: number;
  mentorTier: string;
  score: number;
  isTwoWaySwap: boolean;
  skillsTheyTeachMe: Array<{ skillId: string; name: string; category: string; level: string; note: string }>;
  skillsITeachThem: Array<{ skillId: string; name: string; category: string; level: string }>;
  categoryOverlaps: string[];
  overlappingSlotCount: number;
  overlappingSlots: AvailabilitySlot[];
  semanticScore: number;
  breakdown: string[];
}

export interface SkillLoopResult {
  id: string;
  length: 2 | 3;
  score: number;
  availabilityOverlap: number;
  edges: Array<{
    fromUserId: string;
    fromUserName: string;
    toUserId: string;
    toUserName: string;
    skillId: string;
    skillName: string;
    category: string;
    level: string;
  }>;
  summary: string;
}

export interface LearningRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterDepartment: string;
  requesterAvatar: string | null;
  skillId: string;
  skillName: string;
  skillCategory: string;
  title: string;
  description: string;
  targetLevel: string;
  preferredWindow: string;
  durationMins: number;
  urgency: 'Low' | 'Medium' | 'High';
  status: 'open' | 'scheduled' | 'completed' | 'cancelled';
  matchedSessionId: string | null;
  createdAt: string;
  isExpertDomain?: boolean;
  expertLevel?: string | null;
  isRelatedDomain?: boolean;
}

export interface TimelineNode {
  id: string;
  sessionId: string;
  parentTopicId: string | null;
  title: string;
  note: string;
  resourceUrl: string;
  isDefaultIntro: boolean;
  status: 'running' | 'paused' | 'completed';
  startedAt: string;
  pausedAt: string | null;
  accumulatedPausedSeconds: number;
  endedAt: string | null;
  durationSeconds: number;
  liveElapsedSeconds: number;
  orderIndex: number;
  subTopics: TimelineNode[];
}

export interface SessionFeedback {
  id: string;
  rating: number;
  tags: string[];
  comment: string;
  topicsAchieved: string[];
  createdAt: string;
}

export interface PeerSession {
  id: string;
  requestId: string | null;
  teacherId: string;
  teacherName: string;
  teacherDepartment: string;
  teacherAvatar: string | null;
  learnerId: string;
  learnerName: string;
  learnerDepartment: string;
  learnerAvatar: string | null;
  skillId: string;
  skillSlug?: string;
  skillName: string;
  skillCategory: string;
  skillSummary: string;
  thumbnailUrl?: string;
  overviewBullets: string[];
  prepTips: string[];
  title: string;
  goal: string;
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  scheduledAt: string;
  durationMins: number;
  startedAt: string | null;
  endedAt: string | null;
  actualDurationSeconds: number;
  roomKey: string;
  whiteboardSnapshot: string | null;
  settledAt: string | null;
  isSample?: boolean;
  creditHold?: boolean;
  myReport?: { id: string; reason: string; status: string; created_at: string } | null;
  learnerCount?: number;
  maxLearners?: number;
  participants?: Array<{ userId: string; role: string; name: string; avatarUrl: string | null }>;
  createdAt: string;
  introNudgeSeconds: number;
  timeline: TimelineNode[];
  feedback: SessionFeedback | null;
}

export interface LedgerEntry {
  id: string;
  sessionId: string | null;
  delta: number;
  reason: string;
  description: string;
  createdAt: string;
}

export interface ProgressEntry {
  skillId: string;
  name: string;
  category: string;
  thumbnailUrl?: string;
  targetLevel: string;
  urgency: string;
  sessionsCompleted: number;
  totalMinutes: number;
  topicsCovered: string[];
  bestQuizScore: number | null;
  latestWeakTopics: string[];
  quizAvailable: boolean;
  mastery: string;
}

export interface TeachingExpertiseEntry {
  skillId: string;
  name: string;
  category: string;
  thumbnailUrl: string;
  level: string;
  note: string;
  sessionsTaught: number;
  minutesTaught: number;
  avgRating: number;
  openDemandCount: number;
}

export interface CatalogSkill {
  id: string;
  name: string;
  slug: string;
  category: string;
  summary: string;
  thumbnailUrl: string;
  overviewBullets: string[];
  prepTips: string[];
  mentorCount: number;
  learnerCount: number;
  openRequestCount: number;
  sessionCount: number;
  hasQuiz: boolean;
  quizCount: number;
  topMentors: Array<{
    id: string;
    name: string;
    avatarUrl: string | null;
    level: string;
    avgRating: number;
  }>;
}

export interface CatalogSession {
  id: string;
  title: string;
  goal: string;
  status: 'scheduled' | 'live' | 'completed';
  scheduledAt: string;
  durationMins: number;
  actualDurationSeconds: number;
  skillId: string;
  skillSlug?: string;
  skillName: string;
  skillCategory: string;
  thumbnailUrl: string;
  teacherId: string;
  teacherName: string;
  teacherDepartment: string;
  teacherAvatar: string | null;
  topicCount: number;
  learnerCount?: number;
  maxLearners?: number;
  isEnrolled?: boolean;
  rating: number;
  mentorTier?: string;
  preferenceMatch?: 'exact' | 'category' | 'none';
}

export interface CatalogMentor {
  id: string;
  name: string;
  department: string;
  yearOfStudy: string;
  bio: string;
  avatarUrl: string | null;
  completedTaught: number;
  avgRating: number;
  reviewCount: number;
  mentorTier: string;
  teachSkills: Array<{ id: string; name: string; category: string; level: string }>;
}

export interface CatalogPayload {
  categories: string[];
  skills: CatalogSkill[];
  sessions: CatalogSession[];
  mentors: CatalogMentor[];
  openRequests: Array<{
    id: string;
    title: string;
    description: string;
    urgency: string;
    preferredWindow: string;
    durationMins: number;
    skillId: string;
    skillName: string;
    skillCategory: string;
    requesterName: string;
    requesterDepartment: string;
  }>;
  stats: {
    totalSkills: number;
    totalMentors: number;
    activeSessions: number;
    openRequests: number;
  };
}

export interface DashboardPayload {
  user: UserProfile;
  kpis: {
    creditBalance: number;
    completedSessions: number;
    avgRating: number;
    reviewCount: number;
    hoursLearned: number;
    hoursTaught: number;
    mentorTier: string;
    activeLoopsCount: number;
    skillsTeaching?: number;
    skillsLearning?: number;
  };
  upcomingSessions: PeerSession[];
  completedSessions: PeerSession[];
  activeRequests: Array<{
    id: string;
    title: string;
    status: string;
    urgency: string;
    preferredWindow: string;
    skillName: string;
  }>;
  progress: ProgressEntry[];
  teachingExpertise?: TeachingExpertiseEntry[];
  ledger: LedgerEntry[];
  topLoop: SkillLoopResult | null;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}
