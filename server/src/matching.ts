import type { DatabaseSync } from 'node:sqlite';
import { safeJsonParse } from './db.js';
import { getMentorTier } from './credits.js';

export interface AvailabilitySlot {
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  start: string;
  end: string;
}

export interface UserSkillView {
  id: string;
  skillId: string;
  name: string;
  slug: string;
  category: string;
  role: 'teach' | 'learn';
  level: string;
  note: string;
  urgency: string;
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

export interface SkillLoopEdge {
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  skillId: string;
  skillName: string;
  category: string;
  level: string;
}

export interface SkillLoopResult {
  id: string;
  length: 2 | 3;
  score: number;
  availabilityOverlap: number;
  edges: SkillLoopEdge[];
  summary: string;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'want', 'learn', 'need', 'help',
  'into', 'your', 'about', 'have', 'been', 'will', 'would', 'could', 'like', 'basics',
  'getting', 'started', 'some', 'more', 'very', 'good', 'using', 'used', 'work',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function computeTfIdfCosine(docA: string, docB: string, corpus: string[]): number {
  const tokensA = tokenize(docA);
  const tokensB = tokenize(docB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const docsTokens = corpus.map((c) => new Set(tokenize(c)));
  const N = Math.max(1, docsTokens.length);
  const vocab = new Set([...tokensA, ...tokensB]);

  const tf = (tokens: string[]) => {
    const counts = new Map<string, number>();
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
    return counts;
  };

  const tfA = tf(tokensA);
  const tfB = tf(tokensB);

  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (const term of vocab) {
    let df = 0;
    for (const docSet of docsTokens) {
      if (docSet.has(term)) df++;
    }
    const idf = Math.log((N + 1) / (df + 1)) + 1;
    const wA = (tfA.get(term) || 0) * idf;
    const wB = (tfB.get(term) || 0) * idf;
    dot += wA * wB;
    magA += wA * wA;
    magB += wB * wB;
  }

  if (magA === 0 || magB === 0) return 0;
  return Math.min(1, dot / (Math.sqrt(magA) * Math.sqrt(magB)));
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function computeSlotOverlap(a: AvailabilitySlot[], b: AvailabilitySlot[]): AvailabilitySlot[] {
  const overlaps: AvailabilitySlot[] = [];
  for (const sa of a) {
    for (const sb of b) {
      if (sa.day !== sb.day) continue;
      const start = Math.max(toMinutes(sa.start), toMinutes(sb.start));
      const end = Math.min(toMinutes(sa.end), toMinutes(sb.end));
      if (end - start >= 30) {
        const fmt = (mins: number) =>
          `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
        overlaps.push({ day: sa.day, start: fmt(start), end: fmt(end) });
      }
    }
  }
  return overlaps;
}

interface RawUser {
  id: string;
  name: string;
  department: string;
  year_of_study: string;
  bio: string;
  avatar_url: string | null;
  availability_json: string;
}

interface RawUserSkill {
  user_id: string;
  skill_id: string;
  name: string;
  slug: string;
  category: string;
  summary: string;
  role: 'teach' | 'learn';
  level: string;
  note: string;
  urgency: string;
}

function loadGraphData(db: DatabaseSync) {
  const users = db
    .prepare('SELECT id, name, department, year_of_study, bio, avatar_url, availability_json FROM users')
    .all() as unknown as RawUser[];

  const skills = db
    .prepare(
      `SELECT us.user_id, us.skill_id, sk.name, sk.slug, sk.category, sk.summary,
              us.role, us.level, us.note, us.urgency
       FROM user_skills us
       JOIN skills sk ON sk.id = us.skill_id`
    )
    .all() as unknown as RawUserSkill[];

  const ratingRows = db
    .prepare(
      `SELECT reviewee_id, AVG(rating) AS avg_rating, COUNT(*) AS review_count
       FROM feedback
       GROUP BY reviewee_id`
    )
    .all() as Array<{ reviewee_id: string; avg_rating: number; review_count: number }>;

  const taughtRows = db
    .prepare(
      `SELECT teacher_id, COUNT(*) AS cnt
       FROM sessions
       WHERE status = 'completed'
       GROUP BY teacher_id`
    )
    .all() as Array<{ teacher_id: string; cnt: number }>;

  const skillsByUser = new Map<string, RawUserSkill[]>();
  for (const s of skills) {
    if (!skillsByUser.has(s.user_id)) skillsByUser.set(s.user_id, []);
    skillsByUser.get(s.user_id)!.push(s);
  }

  const ratings = new Map(ratingRows.map((r) => [r.reviewee_id, { avg: Number(r.avg_rating), count: Number(r.review_count) }]));
  const taughtCount = new Map(taughtRows.map((t) => [t.teacher_id, Number(t.cnt)]));

  return { users, skillsByUser, ratings, taughtCount };
}

export function findMatchesForUser(
  db: DatabaseSync,
  userId: string,
  filters?: { swapOnly?: boolean; category?: string; minOverlap?: number; search?: string }
): MatchCandidate[] {
  const { users, skillsByUser, ratings, taughtCount } = loadGraphData(db);
  const me = users.find((u) => u.id === userId);
  if (!me) return [];

  const mySlots = safeJsonParse<AvailabilitySlot[]>(me.availability_json, []);
  const mySkills = skillsByUser.get(userId) || [];
  const myTeach = mySkills.filter((s) => s.role === 'teach');
  const myLearn = mySkills.filter((s) => s.role === 'learn');
  const myTeachIds = new Set(myTeach.map((s) => s.skill_id));
  const myLearnIds = new Set(myLearn.map((s) => s.skill_id));
  const myLearnCategories = new Set(myLearn.map((s) => s.category));

  const myLearnDoc = myLearn.map((s) => `${s.name} ${s.category} ${s.summary} ${s.note}`).join(' ');
  const corpus = users.map((u) =>
    (skillsByUser.get(u.id) || [])
      .map((s) => `${s.name} ${s.category} ${s.summary} ${s.note}`)
      .join(' ')
  );

  const levelRank: Record<string, number> = { Beginner: 1, Intermediate: 2, Advanced: 3, Expert: 4 };
  const results: MatchCandidate[] = [];

  for (const peer of users) {
    if (peer.id === userId) continue;

    const peerSkills = skillsByUser.get(peer.id) || [];
    const peerTeach = peerSkills.filter((s) => s.role === 'teach');
    const peerLearn = peerSkills.filter((s) => s.role === 'learn');

    const theyTeachMe = peerTeach
      .filter((s) => myLearnIds.has(s.skill_id))
      .map((s) => ({
        skillId: s.skill_id,
        name: s.name,
        category: s.category,
        level: s.level,
        note: s.note,
      }));

    const iTeachThem = peerLearn
      .filter((s) => myTeachIds.has(s.skill_id))
      .map((s) => ({
        skillId: s.skill_id,
        name: s.name,
        category: s.category,
        level: myTeach.find((m) => m.skill_id === s.skill_id)?.level || 'Intermediate',
      }));

    const categoryOverlaps = Array.from(
      new Set(
        peerTeach
          .filter((s) => myLearnCategories.has(s.category) && !myLearnIds.has(s.skill_id))
          .map((s) => s.category)
      )
    );

    const peerTeachDoc = peerTeach.map((s) => `${s.name} ${s.category} ${s.summary} ${s.note}`).join(' ');
    const semanticSim = computeTfIdfCosine(myLearnDoc, peerTeachDoc, corpus);
    const semanticScore = Math.round(semanticSim * 10);

    // Include if exact match, category overlap, or meaningful semantic match
    if (theyTeachMe.length === 0 && iTeachThem.length === 0 && categoryOverlaps.length === 0 && semanticSim < 0.22) {
      continue;
    }

    const isTwoWaySwap = theyTeachMe.length > 0 && iTeachThem.length > 0;
    const peerSlots = safeJsonParse<AvailabilitySlot[]>(peer.availability_json, []);
    const overlappingSlots = computeSlotOverlap(mySlots, peerSlots);
    const ratingInfo = ratings.get(peer.id) || { avg: 0, count: 0 };
    const completed = taughtCount.get(peer.id) || 0;

    let score = 0;
    const breakdown: string[] = [];

    if (isTwoWaySwap) {
      score += 40;
      breakdown.push('2-way swap');
    } else if (theyTeachMe.length > 0) {
      score += 26;
      breakdown.push(`${theyTeachMe.length} exact skill match`);
    } else if (categoryOverlaps.length > 0) {
      score += 14;
      breakdown.push(`Category overlap: ${categoryOverlaps.slice(0, 2).join(', ')}`);
    } else if (iTeachThem.length > 0) {
      score += 10;
      breakdown.push('Needs a skill you teach');
    }

    if (theyTeachMe.length > 0) {
      const avgGap = theyTeachMe.reduce((sum, s) => {
        const myLvl = myLearn.find((m) => m.skill_id === s.skillId)?.level || 'Beginner';
        return sum + Math.max(0, (levelRank[s.level] || 2) - (levelRank[myLvl] || 1));
      }, 0) / theyTeachMe.length;
      score += Math.min(12, Math.round(avgGap * 5));
    }

    if (overlappingSlots.length > 0) {
      score += Math.min(20, overlappingSlots.length * 7);
      breakdown.push(`${overlappingSlots.length} overlapping ${overlappingSlots.length === 1 ? 'slot' : 'slots'}`);
    }

    if (semanticScore >= 2) {
      score += semanticScore;
      if (theyTeachMe.length === 0) breakdown.push(`Semantic fit ${Math.round(semanticSim * 100)}%`);
    }

    if (ratingInfo.count > 0) {
      score += Math.round((ratingInfo.avg / 5) * 8) + Math.min(4, completed);
      breakdown.push(`${ratingInfo.avg.toFixed(1)}/5 mentor`);
    } else if (completed > 0) {
      score += Math.min(4, completed);
      breakdown.push(`${completed} taught`);
    }

    const candidate: MatchCandidate = {
      userId: peer.id,
      name: peer.name,
      department: peer.department,
      yearOfStudy: peer.year_of_study,
      bio: peer.bio,
      avatarUrl: peer.avatar_url,
      avgRating: ratingInfo.count > 0 ? Math.round(ratingInfo.avg * 10) / 10 : 0,
      reviewCount: ratingInfo.count,
      completedTaught: completed,
      mentorTier: getMentorTier(completed, ratingInfo.avg),
      score: Math.min(100, score),
      isTwoWaySwap,
      skillsTheyTeachMe: theyTeachMe,
      skillsITeachThem: iTeachThem,
      categoryOverlaps,
      overlappingSlotCount: overlappingSlots.length,
      overlappingSlots,
      semanticScore: Math.round(semanticSim * 100),
      breakdown,
    };

    // Apply optional filters
    if (filters?.swapOnly && !candidate.isTwoWaySwap) continue;
    if (filters?.minOverlap && candidate.overlappingSlotCount < filters.minOverlap) continue;
    if (filters?.category) {
      const cat = filters.category.toLowerCase();
      const hasCat =
        candidate.skillsTheyTeachMe.some((s) => s.category.toLowerCase() === cat) ||
        candidate.skillsITeachThem.some((s) => s.category.toLowerCase() === cat) ||
        candidate.categoryOverlaps.some((c) => c.toLowerCase() === cat);
      if (!hasCat) continue;
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      const blob = [
        candidate.name,
        candidate.department,
        candidate.bio,
        ...candidate.skillsTheyTeachMe.map((s) => `${s.name} ${s.category} ${s.note}`),
        ...candidate.skillsITeachThem.map((s) => `${s.name} ${s.category}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!blob.includes(q)) continue;
    }

    results.push(candidate);
  }

  return results.sort((a, b) => b.score - a.score || b.overlappingSlotCount - a.overlappingSlotCount);
}

/**
 * Graph cycle detector: finds direct 2-way swaps (A <-> B) and
 * circular 3-person Skill Loops (A -> B -> C -> A) rooted at userId.
 */
export function findSkillLoops(db: DatabaseSync, userId: string): SkillLoopResult[] {
  const { users, skillsByUser, ratings } = loadGraphData(db);
  const userMap = new Map(users.map((u) => [u.id, u]));
  if (!userMap.has(userId)) return [];

  // Build adjacency: fromUser -> Array<Edge>
  const adj = new Map<string, SkillLoopEdge[]>();

  for (const fromUser of users) {
    const fromTeach = (skillsByUser.get(fromUser.id) || []).filter((s) => s.role === 'teach');
    if (fromTeach.length === 0) continue;

    for (const toUser of users) {
      if (fromUser.id === toUser.id) continue;
      const toLearn = (skillsByUser.get(toUser.id) || []).filter((s) => s.role === 'learn');
      const toLearnIds = new Set(toLearn.map((s) => s.skill_id));

      for (const s of fromTeach) {
        if (toLearnIds.has(s.skill_id)) {
          if (!adj.has(fromUser.id)) adj.set(fromUser.id, []);
          adj.get(fromUser.id)!.push({
            fromUserId: fromUser.id,
            fromUserName: fromUser.name,
            toUserId: toUser.id,
            toUserName: toUser.name,
            skillId: s.skill_id,
            skillName: s.name,
            category: s.category,
            level: s.level,
          });
        }
      }
    }
  }

  const seen = new Set<string>();
  const loops: SkillLoopResult[] = [];

  const getOverlapScore = (ids: string[]) => {
    let total = 0;
    for (let i = 0; i < ids.length; i++) {
      const a = safeJsonParse<AvailabilitySlot[]>(userMap.get(ids[i])?.availability_json, []);
      const b = safeJsonParse<AvailabilitySlot[]>(userMap.get(ids[(i + 1) % ids.length])?.availability_json, []);
      total += computeSlotOverlap(a, b).length;
    }
    return total;
  };

  const getAvgRating = (ids: string[]) => {
    const vals = ids.map((id) => ratings.get(id)?.avg || 4.0);
    return vals.reduce((sum, v) => sum + v, 0) / vals.length;
  };

  // Deduplicate keeping best skill per directed pair when exploring 3-cycles
  const outgoing = adj.get(userId) || [];

  for (const e1 of outgoing) {
    const bEdges = adj.get(e1.toUserId) || [];
    // Check 2-way loop: me -> B -> me
    for (const e2 of bEdges) {
      if (e2.toUserId === userId) {
        const sig = [userId, e1.toUserId].sort().join('|') + `:${e1.skillId}:${e2.skillId}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          const overlap = getOverlapScore([userId, e1.toUserId]);
          const score = Math.min(100, 72 + overlap * 5 + Math.round(getAvgRating([userId, e1.toUserId]) * 2));
          loops.push({
            id: `loop2-${e1.toUserId}-${e1.skillId}-${e2.skillId}`,
            length: 2,
            score,
            availabilityOverlap: overlap,
            edges: [e1, e2],
            summary: `Direct swap: ${e1.skillName} for ${e2.skillName}`,
          });
        }
      }
    }

    // Check 3-way loop: me -> B -> C -> me
    for (const e2 of bEdges) {
      if (e2.toUserId === userId) continue;
      const cEdges = adj.get(e2.toUserId) || [];
      for (const e3 of cEdges) {
        if (e3.toUserId !== userId) continue;
        const canonical = `${e1.toUserId}:${e2.toUserId}:${e1.skillId}:${e2.skillId}:${e3.skillId}`;
        if (seen.has(canonical)) continue;
        seen.add(canonical);

        const overlap = getOverlapScore([userId, e1.toUserId, e2.toUserId]);
        const score = Math.min(
          100,
          64 + overlap * 4 + Math.round(getAvgRating([userId, e1.toUserId, e2.toUserId]) * 3)
        );
        loops.push({
          id: `loop3-${e1.toUserId}-${e2.toUserId}-${e1.skillId}`,
          length: 3,
          score,
          availabilityOverlap: overlap,
          edges: [e1, e2, e3],
          summary: `3-peer circle: you teach ${e1.skillName}, receive ${e3.skillName}`,
        });
      }
    }
  }

  // Prefer crisp variety: top 3-way loops + top 2-way swaps
  return loops
    .sort((a, b) => b.length - a.length || b.score - a.score)
    .slice(0, 12);
}
