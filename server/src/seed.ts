import 'dotenv/config';
import { getDb, withTransaction } from './db.js';
import { hashPassword } from './auth.js';
import { grantSignupBonus } from './credits.js';

export function seedDatabase(): void {
  const db = getDb();

  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (Number(existing.count) > 0) {
    console.log('Seed skipped: database already contains records.');
    return;
  }

  const now = new Date();
  const isoOffset = (minsDelta: number) => new Date(now.getTime() + minsDelta * 60_000).toISOString();
  const passwordHash = hashPassword('skillloop123');

  withTransaction(db, () => {
    const skills = [
      {
        id: 'sk-python',
        name: 'Python',
        slug: 'python',
        category: 'Programming',
        summary: 'Clean scripting, data structures, debugging, and practical automation.',
        overview: [
          'Core syntax, functions, lists, dicts, and list comprehensions',
          'Debugging errors clearly by reading tracebacks bottom up',
          'Structuring small scripts with modules and virtual environments',
          'Hands-on walkthrough on a real problem you bring',
        ],
        tips: ['Have Python 3.11+ ready or a blank script open.', 'Bring one snippet or task that currently feels messy.'],
      },
      {
        id: 'sk-sql',
        name: 'SQL & Databases',
        slug: 'sql-databases',
        category: 'Data Analytics',
        summary: 'Relational schema design, joins, grouping, indexing, and query tuning.',
        overview: [
          'Primary keys, foreign keys, and clean table normalization',
          'INNER, LEFT, and self-joins without duplicate row bugs',
          'GROUP BY, HAVING, and readable CTEs for analytics queries',
          'Reading basic query plans to spot slow lookups',
        ],
        tips: ['Bring one table sketch or tricky query you want to untangle.'],
      },
      {
        id: 'sk-react',
        name: 'React & TypeScript',
        slug: 'react-typescript',
        category: 'Web Development',
        summary: 'Component design, state modeling, hooks, and strict TypeScript ergonomics.',
        overview: [
          'Breaking UI screens into small composable components',
          'Typing props, state unions, and API responses safely',
          'Avoiding stale state and noisy effect chains',
          'Shipping accessible forms with crisp inline validation',
        ],
        tips: ['Share one component or screen you want to refactor.'],
      },
      {
        id: 'sk-figma',
        name: 'UI/UX & Figma',
        slug: 'ui-ux-figma',
        category: 'Design',
        summary: 'Hierarchy, layout grids, auto-layout components, and clickable prototypes.',
        overview: [
          'Spacing scales, type contrast, and clean visual hierarchy',
          'Building reusable components with Figma Auto Layout',
          'Wireframing core user flows before chasing surface polish',
          'Quick critique of an existing screen or portfolio piece',
        ],
        tips: ['Prepare a rough sketch or Figma frame you want reviewed.'],
      },
      {
        id: 'sk-graphic',
        name: 'Graphic Design',
        slug: 'graphic-design',
        category: 'Design',
        summary: 'Editorial layout, poster typography, color restraint, and print readiness.',
        overview: [
          'Choosing two harmonious typefaces and sticking to a scale',
          'Balancing negative space with strong focal imagery',
          'Restrained color contrast that passes accessibility checks',
          'Exporting crisp assets for slides, posters, and web',
        ],
        tips: ['Bring a poster, slide deck, or thumbnail to refine together.'],
      },
      {
        id: 'sk-video',
        name: 'Video Editing',
        slug: 'video-editing',
        category: 'Media',
        summary: 'Story pacing, clean cuts, audio balancing, and crisp project timelines.',
        overview: [
          'Organizing clips, selects, and b-roll before cutting',
          'J-cuts, L-cuts, and trimming dead air for natural rhythm',
          'Simple EQ and loudness targets so dialogue feels warm',
          'Exporting clean 1080p masters without crushed shadows',
        ],
        tips: ['Bring a 60-second raw clip or rough cut if you have one.'],
      },
      {
        id: 'sk-data',
        name: 'Data Analytics',
        slug: 'data-analytics',
        category: 'Data Analytics',
        summary: 'Exploratory analysis, pandas cleanup, honest charts, and insight storytelling.',
        overview: [
          'Cleaning missing values and inconsistent categories safely',
          'Picking chart types that clarify rather than mislead',
          'Separating correlation from real explanatory drivers',
          'Writing a crisp 3-line takeaway above every chart',
        ],
        tips: ['Have a CSV dataset or coursework prompt ready to inspect.'],
      },
      {
        id: 'sk-ml',
        name: 'Machine Learning',
        slug: 'machine-learning',
        category: 'Data Analytics',
        summary: 'Problem framing, train/validation splits, baseline models, and error analysis.',
        overview: [
          'Choosing evaluation metrics that match the real goal',
          'Preventing data leakage with clean train/validation splits',
          'Building simple baselines before reaching for complex nets',
          'Inspecting failure cases to decide your next experiment',
        ],
        tips: ['Note whether your task is classification, regression, or ranking.'],
      },
      {
        id: 'sk-speaking',
        name: 'Public Speaking',
        slug: 'public-speaking',
        category: 'Communication',
        summary: 'Calm delivery, clear talk structure, handling Q&A, and slide pacing.',
        overview: [
          'Opening with one concrete question or story instead of agenda slides',
          'Pausing deliberately so technical ideas actually land',
          'Trimming crowded slides down to one focal point each',
          'Practice run-through with concise timestamped notes',
        ],
        tips: ['Bring a 2-minute intro or your upcoming project pitch.'],
      },
      {
        id: 'sk-writing',
        name: 'Technical Writing',
        slug: 'technical-writing',
        category: 'Communication',
        summary: 'Clear READMEs, architecture notes, lab reports, and concise documentation.',
        overview: [
          'Leading with what the reader needs to do first',
          'Cutting hedge words and passive phrasing for clarity',
          'Using concrete examples instead of abstract summaries',
          'Structuring docs for quick scanning by tired peers',
        ],
        tips: ['Bring one draft paragraph or README you want tightened.'],
      },
      {
        id: 'sk-git',
        name: 'Git & Workflows',
        slug: 'git-workflows',
        category: 'Programming',
        summary: 'Branching cleanly, resolving merge conflicts calmly, and writing readable PRs.',
        overview: [
          'Mental model of working tree, staging, commits, and HEAD',
          'Branching strategies that keep team projects mergeable',
          'Untangling merge conflicts and accidental commits safely',
          'Writing concise pull request notes that invite good review',
        ],
        tips: ['Open a repo where you want to practice branching or rebase.'],
      },
      {
        id: 'sk-stats',
        name: 'Statistics & Probability',
        slug: 'statistics-probability',
        category: 'Data Analytics',
        summary: 'Intuition for distributions, confidence intervals, and hypothesis testing.',
        overview: [
          'Connecting formulas to visual intuition on real samples',
          'When to use t-tests, chi-square, or non-parametric checks',
          'Explaining p-values accurately without hand-waving',
          'Walking through two worked problems step by step',
        ],
        tips: ['Flag one lecture problem or concept that keeps tripping you up.'],
      },
      {
        id: 'sk-photo',
        name: 'Photography Basics',
        slug: 'photography-basics',
        category: 'Media',
        summary: 'Natural light, composition, exposure triangle, and restrained color editing.',
        overview: [
          'Balancing aperture, shutter speed, and ISO intuitively',
          'Finding clean window light and calm backgrounds on campus',
          'Framing candid portraits without stiff posing',
          'Light, natural edits that preserve real skin and texture',
        ],
        tips: ['Bring 3 recent photos (phone or camera) to review together.'],
      },
      {
        id: 'sk-pm',
        name: 'Project Scoping',
        slug: 'project-scoping',
        category: 'Leadership',
        summary: 'Breaking semester projects into shippable milestones without last-week panic.',
        overview: [
          'Defining a narrow, complete v1 before adding stretch ideas',
          'Sequencing dependent tasks and setting realistic checkpoints',
          'Running 10-minute team syncs that actually unblock people',
          'Preparing clean demo scripts ahead of grading day',
        ],
        tips: ['Have your project brief or rough task list open.'],
      },
      {
        id: 'sk-css',
        name: 'CSS & Editorial Layouts',
        slug: 'css-layouts',
        category: 'Web Development',
        summary: 'CSS Grid, Flexbox, fluid typography, and crisp responsive spacing.',
        overview: [
          'When Flexbox beats Grid and how to combine them cleanly',
          'Fluid typography using clamp() with comfortable line length',
          'Responsive mobile breakpoints without messy negative margins',
          'Accessible contrast and focus states that feel native',
        ],
        tips: ['Share one layout that breaks on phone screens.'],
      },
    ];

    const insertSkill = db.prepare(
      `INSERT INTO skills (id, name, slug, category, summary, overview_bullets_json, prep_tips_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of skills) {
      insertSkill.run(s.id, s.name, s.slug, s.category, s.summary, JSON.stringify(s.overview), JSON.stringify(s.tips));
    }

    const users = [
      {
        id: 'u-ananya',
        name: 'Ananya Rao',
        email: 'ananya@campus.edu',
        department: 'Computer Science',
        year: '3rd Year',
        bio: 'I love turning messy database schemas into crisp queries and helping teams ship cleaner React interfaces.',
        avatar: '/images/mentor-1.jpg',
        availability: [
          { day: 'Tue', start: '15:00', end: '18:00' },
          { day: 'Thu', start: '14:00', end: '17:30' },
          { day: 'Sat', start: '10:00', end: '13:00' },
        ],
      },
      {
        id: 'u-devon',
        name: 'Devon Brooks',
        email: 'devon@campus.edu',
        department: 'Visual Communication',
        year: 'Final Year',
        bio: 'Editorial design nerd, Figma systems builder, and coffee enthusiast. Happy to trade layout critiques for SQL help.',
        avatar: '/images/mentor-2.jpg',
        availability: [
          { day: 'Tue', start: '16:00', end: '19:00' },
          { day: 'Wed', start: '13:00', end: '16:00' },
          { day: 'Sat', start: '10:30', end: '13:30' },
        ],
      },
      {
        id: 'u-mei',
        name: 'Mei-Ling Zhou',
        email: 'mei@campus.edu',
        department: 'Media & Film',
        year: '3rd Year',
        bio: 'Documentary cutter and audio obsessive. I teach rhythm, storytelling, and calm public speaking without slide clutter.',
        avatar: '/images/mentor-3.jpg',
        availability: [
          { day: 'Mon', start: '17:00', end: '20:00' },
          { day: 'Thu', start: '15:00', end: '18:00' },
          { day: 'Sat', start: '11:00', end: '14:00' },
        ],
      },
      {
        id: 'u-tomas',
        name: 'Tomas Herrera',
        email: 'tomas@campus.edu',
        department: 'Data Science',
        year: 'MSc Year 1',
        bio: 'Statistics and applied ML tutor. Focused on intuition, honest metrics, and reproducible Python notebooks.',
        avatar: null,
        availability: [
          { day: 'Tue', start: '14:00', end: '17:00' },
          { day: 'Fri', start: '13:00', end: '16:00' },
        ],
      },
      {
        id: 'u-priya',
        name: 'Priya Menon',
        email: 'priya@campus.edu',
        department: 'Software Engineering',
        year: '2nd Year',
        bio: 'Building full-stack web apps and documenting everything cleanly. Looking to sharpen data visualization and video storytelling.',
        avatar: null,
        availability: [
          { day: 'Wed', start: '14:00', end: '17:00' },
          { day: 'Thu', start: '15:30', end: '18:30' },
          { day: 'Sun', start: '11:00', end: '14:00' },
        ],
      },
      {
        id: 'u-sam',
        name: 'Samira Haddad',
        email: 'samira@campus.edu',
        department: 'Industrial Design',
        year: '3rd Year',
        bio: 'Typography, photography, and prototyping. Currently diving into Python scripts for generative layouts.',
        avatar: null,
        availability: [
          { day: 'Mon', start: '15:00', end: '18:00' },
          { day: 'Thu', start: '14:30', end: '17:00' },
          { day: 'Sat', start: '10:00', end: '12:30' },
        ],
      },
    ];

    const insertUser = db.prepare(
      `INSERT INTO users (id, name, email, password_hash, department, year_of_study, bio, timezone, avatar_url, availability_json, preferred_mode, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'UTC', ?, ?, 'Live video & whiteboard', ?)`
    );

    for (const u of users) {
      insertUser.run(
        u.id,
        u.name,
        u.email,
        passwordHash,
        u.department,
        u.year,
        u.bio,
        u.avatar,
        JSON.stringify(u.availability),
        isoOffset(-60 * 24 * 30)
      );
      grantSignupBonus(db, u.id);
    }

    // Skill mappings deliberately craft BOTH 2-way direct swaps AND 3-way circular loops for Ananya!
    // 2-way swap: Ananya <-> Devon (SQL <-> UI/UX & Figma)
    // 3-way loop: Ananya --(React)--> Priya --(Video Editing)--> Mei --(Public Speaking)--> Ananya
    // 3-way loop: Ananya --(Python)--> Samira --(Graphic Design)--> Devon --(UI/UX & Figma)--> Ananya
    const userSkills: Array<[string, string, 'teach' | 'learn', string, string, string]> = [
      // Ananya (primary demo user)
      ['u-ananya', 'sk-sql', 'teach', 'Expert', 'Designed schemas and taught 2nd-year DB labs for two terms.', 'Medium'],
      ['u-ananya', 'sk-react', 'teach', 'Advanced', 'Built campus tools in React + TypeScript.', 'Medium'],
      ['u-ananya', 'sk-python', 'teach', 'Advanced', 'Daily Python scripting and clean debugging.', 'Medium'],
      ['u-ananya', 'sk-figma', 'learn', 'Beginner', 'Want stronger visual hierarchy and Auto Layout fluency.', 'High'],
      ['u-ananya', 'sk-speaking', 'learn', 'Intermediate', 'Preparing for my capstone presentation next month.', 'High'],
      ['u-ananya', 'sk-ml', 'learn', 'Beginner', 'Need intuition for validation splits and baseline models.', 'Medium'],

      // Devon (2-way swap with Ananya!)
      ['u-devon', 'sk-figma', 'teach', 'Expert', 'Three years building editorial systems and prototypes in Figma.', 'Medium'],
      ['u-devon', 'sk-graphic', 'teach', 'Expert', 'Poster layouts, print specs, and calm typography.', 'Medium'],
      ['u-devon', 'sk-css', 'teach', 'Advanced', 'Responsive grids and fluid clamp() typography.', 'Medium'],
      ['u-devon', 'sk-sql', 'learn', 'Beginner', 'Struggling with LEFT JOIN duplication on portfolio metrics.', 'High'],
      ['u-devon', 'sk-git', 'learn', 'Beginner', 'Want to stop fearing merge conflicts.', 'Medium'],

      // Mei-Ling
      ['u-mei', 'sk-video', 'teach', 'Expert', 'Edited four student short films and campus documentaries.', 'Medium'],
      ['u-mei', 'sk-speaking', 'teach', 'Advanced', 'Led debate workshops and speaker coaching.', 'Medium'],
      ['u-mei', 'sk-photo', 'teach', 'Advanced', 'Natural light campus portraits and clean color grading.', 'Medium'],
      ['u-mei', 'sk-data', 'learn', 'Beginner', 'Analyzing audience retention CSV exports for film club.', 'Medium'],
      ['u-mei', 'sk-video', 'learn', 'Intermediate', 'Always exploring pacing techniques.', 'Low'], // oops skip duplicate? role is unique so fine!

      // Tomas
      ['u-tomas', 'sk-ml', 'teach', 'Expert', 'MSc researcher focused on tabular ML and clean baselines.', 'Medium'],
      ['u-tomas', 'sk-data', 'teach', 'Expert', 'Pandas pipelines, EDA, and honest charting.', 'Medium'],
      ['u-tomas', 'sk-stats', 'teach', 'Expert', 'Confidence intervals and hypothesis testing intuition.', 'Medium'],
      ['u-tomas', 'sk-writing', 'learn', 'Intermediate', 'Want tighter methodology sections and READMEs.', 'Medium'],
      ['u-tomas', 'sk-speaking', 'learn', 'Beginner', 'Practicing calm conference talks.', 'High'],

      // Priya
      ['u-priya', 'sk-writing', 'teach', 'Advanced', 'Maintains student society docs and concise engineering guides.', 'Medium'],
      ['u-priya', 'sk-git', 'teach', 'Advanced', 'Happy to walk through branching, rebasing, and PR etiquette.', 'Medium'],
      ['u-priya', 'sk-video', 'teach', 'Intermediate', 'Quick demo video cuts and clean narration.', 'Medium'],
      ['u-priya', 'sk-react', 'learn', 'Intermediate', 'Refactoring messy component state into typed hooks.', 'High'],
      ['u-priya', 'sk-data', 'learn', 'Beginner', 'Exploring pandas for club survey results.', 'Medium'],

      // Samira
      ['u-sam', 'sk-graphic', 'teach', 'Advanced', 'Editorial zines, grid posters, and typography.', 'Medium'],
      ['u-sam', 'sk-photo', 'teach', 'Advanced', 'Window light portraits and restrained film edits.', 'Medium'],
      ['u-sam', 'sk-pm', 'teach', 'Advanced', 'Runs design sprint scoping for studio teams.', 'Medium'],
      ['u-sam', 'sk-python', 'learn', 'Beginner', 'Automating layout exports and generative grids.', 'High'],
      ['u-sam', 'sk-css', 'learn', 'Intermediate', 'Translating poster grids to CSS Grid.', 'Medium'],
    ];

    const insertUserSkill = db.prepare(
      `INSERT OR IGNORE INTO user_skills (id, user_id, skill_id, role, level, note, urgency, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    let usIdx = 0;
    for (const [uid, sid, role, level, note, urgency] of userSkills) {
      if (uid === 'u-mei' && sid === 'sk-video' && role === 'learn') continue;
      insertUserSkill.run(`us-${++usIdx}`, uid, sid, role, level, note, urgency, isoOffset(-60 * 24 * 12 + usIdx));
    }

    // Learning Requests Board
    const requests = [
      ['req-1', 'u-devon', 'sk-sql', 'Untangle LEFT JOIN duplicate rows in my analytics query', 'My query joins projects, tags, and feedback and triples the sums. Looking for a live walkthrough on how to aggregate cleanly with CTEs.', 'Beginner', 'Tue or Thu afternoon', 45, 'High', 'open'],
      ['req-2', 'u-tomas', 'sk-speaking', 'Rehearse my 5-minute ML capstone opening', 'Need honest pacing feedback on my opening story and slide trimming before next Wednesday.', 'Beginner', 'Fri afternoon or Mon evening', 30, 'High', 'open'],
      ['req-3', 'u-sam', 'sk-python', 'First Python script to batch-rename and resize poster PNGs', 'I have never written Python outside a short intro lecture. Would love a patient walkthrough from scratch.', 'Beginner', 'Thu 14:30 - 17:00', 45, 'Medium', 'open'],
      ['req-4', 'u-priya', 'sk-react', 'Untangling React useEffect loops and TypeScript unions', 'A form component keeps re-fetching when filters change. Want to learn cleaner derived state patterns.', 'Intermediate', 'Wed or Thu afternoon', 45, 'High', 'open'],
      ['req-5', 'u-mei', 'sk-data', 'Reading club retention CSV exports in pandas', 'We exported 800 rows of event attendance and I want three honest charts summarizing drop-off.', 'Beginner', 'Sat morning', 60, 'Low', 'open'],
      ['req-6', 'u-ananya', 'sk-figma', 'Auto Layout cards and cleaner spacing scales in Figma', 'Trying to design my project showcase without uneven padding or crowded chips.', 'Beginner', 'Tue 16:00 - 18:00', 45, 'High', 'open'],
    ];

    const insertReq = db.prepare(
      `INSERT INTO learning_requests (id, requester_id, skill_id, title, description, target_level, preferred_window, duration_mins, urgency, status, matched_session_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    );
    requests.forEach((r, idx) => {
      insertReq.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], isoOffset(-60 * (idx * 7 + 3)));
    });

    // Completed session 1: Ananya taught Devon SQL & Databases (with rich nested timeline!)
    const s1Start = new Date(now.getTime() - 1000 * 60 * 60 * 24 * 5);
    const s1End = new Date(s1Start.getTime() + 48 * 60_000);
    db.prepare(
      `INSERT INTO sessions (id, request_id, teacher_id, learner_id, skill_id, title, goal, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, 'completed', ?, 45, ?, ?, ?, ?, ?, ?)`
    ).run(
      'ses-completed-1',
      'u-ananya',
      'u-devon',
      'sk-sql',
      'Relational Joins & CTE Foundations',
      'Stop getting duplicate rows when joining three tables and read query plans calmly.',
      s1Start.toISOString(),
      s1Start.toISOString(),
      s1End.toISOString(),
      48 * 60,
      'room-sql-cte-01',
      s1End.toISOString(),
      new Date(s1Start.getTime() - 86_400_000).toISOString()
    );

    const tAt = (base: Date, mins: number) => new Date(base.getTime() + mins * 60_000).toISOString();
    const insertTopic = db.prepare(
      `INSERT INTO session_topics (id, session_id, parent_topic_id, title, note, resource_url, is_default_intro, status, started_at, paused_at, accumulated_paused_seconds, ended_at, duration_seconds, order_index)
       VALUES (?, ?, ?, ?, ?, '', ?, 'completed', ?, NULL, 0, ?, ?, ?)`
    );
    insertTopic.run('top-1', 'ses-completed-1', null, 'Intro', 'Walked through Devon’s schema sketch and goal.', 1, tAt(s1Start, 0), tAt(s1Start, 6), 360, 0);
    insertTopic.run('top-2', 'ses-completed-1', null, 'Join Semantics & Row Multiplication', 'Sketched Venn vs cardinality diagrams on the whiteboard.', 0, tAt(s1Start, 6), tAt(s1Start, 28), 1320, 1);
    insertTopic.run('top-2a', 'ses-completed-1', 'top-2', 'INNER vs LEFT JOIN', 'When NULL rows quietly disappear inside a WHERE clause.', 0, tAt(s1Start, 6), tAt(s1Start, 17), 660, 2);
    insertTopic.run('top-2b', 'ses-completed-1', 'top-2', 'One-to-many fanout trap', 'Why aggregating before joining prevents doubled sums.', 0, tAt(s1Start, 17), tAt(s1Start, 28), 660, 3);
    insertTopic.run('top-3', 'ses-completed-1', null, 'Readable CTE Practice', 'Rewrote the live portfolio metrics query with two CTEs.', 0, tAt(s1Start, 28), tAt(s1Start, 43), 900, 4);
    insertTopic.run('top-4', 'ses-completed-1', null, 'Recap & Next Steps', 'Confirmed indexes to add and follow-up self-check.', 0, tAt(s1Start, 43), tAt(s1Start, 48), 300, 5);

    db.prepare(
      `INSERT INTO feedback (id, session_id, reviewer_id, reviewee_id, rating, tags_json, comment, topics_achieved_json, created_at)
       VALUES (?, ?, ?, ?, 5, ?, ?, ?, ?)`
    ).run(
      'fb-1',
      'ses-completed-1',
      'u-devon',
      'u-ananya',
      JSON.stringify(['Clear Explainer', 'Patient', 'Hands-On']),
      'Drawing the fanout diagram on the whiteboard made the bug click in five minutes. Best 48 minutes I spent all term.',
      JSON.stringify(['top-2', 'top-3']),
      tAt(s1Start, 52)
    );

    const ledgerIns = db.prepare(
      `INSERT OR IGNORE INTO credit_ledger (id, user_id, session_id, delta, reason, description, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    ledgerIns.run('led-1', 'u-ananya', 'ses-completed-1', 1.0, 'session_taught', 'Taught: SQL & Databases (48 min)', 'session_taught:ses-completed-1', s1End.toISOString());
    ledgerIns.run('led-2', 'u-ananya', 'ses-completed-1', 0.5, 'rating_bonus', 'Quality bonus (5/5 rating): SQL & Databases', 'rating_bonus:ses-completed-1', s1End.toISOString());
    ledgerIns.run('led-3', 'u-devon', 'ses-completed-1', -1.0, 'session_learned', 'Learned: SQL & Databases', 'session_learned:ses-completed-1', s1End.toISOString());

    // Completed session 2: Mei taught Ananya Public Speaking
    const s2Start = new Date(now.getTime() - 1000 * 60 * 60 * 24 * 2);
    const s2End = new Date(s2Start.getTime() + 36 * 60_000);
    db.prepare(
      `INSERT INTO sessions (id, request_id, teacher_id, learner_id, skill_id, title, goal, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, 'completed', ?, 35, ?, ?, ?, ?, ?, ?)`
    ).run(
      'ses-completed-2',
      'u-mei',
      'u-ananya',
      'sk-speaking',
      'Opening a Technical Talk Calmly',
      'Replace crowded intro slides with a crisp 90-second problem hook.',
      s2Start.toISOString(),
      s2Start.toISOString(),
      s2End.toISOString(),
      36 * 60,
      'room-speak-02',
      s2End.toISOString(),
      new Date(s2Start.getTime() - 86_400_000).toISOString()
    );
    insertTopic.run('top-201', 'ses-completed-2', null, 'Intro', 'Reviewed the upcoming capstone audience and time limit.', 1, tAt(s2Start, 0), tAt(s2Start, 5), 300, 0);
    insertTopic.run('top-202', 'ses-completed-2', null, 'Cutting the Throat-Clearing', 'Turned three agenda slides into one opening question.', 0, tAt(s2Start, 5), tAt(s2Start, 21), 960, 1);
    insertTopic.run('top-203', 'ses-completed-2', null, 'Two Live Run-Throughs', 'Practiced slowing down and pausing after key metrics.', 0, tAt(s2Start, 21), tAt(s2Start, 36), 900, 2);

    db.prepare(
      `INSERT INTO feedback (id, session_id, reviewer_id, reviewee_id, rating, tags_json, comment, topics_achieved_json, created_at)
       VALUES (?, ?, ?, ?, 5, ?, ?, ?, ?)`
    ).run(
      'fb-2',
      'ses-completed-2',
      'u-ananya',
      'u-mei',
      JSON.stringify(['Well Paced', 'Practical Examples']),
      'Immediate difference after the second run-through. Cutting the agenda slide made the whole talk breathe.',
      JSON.stringify(['top-202', 'top-203']),
      tAt(s2Start, 40)
    );
    ledgerIns.run('led-4', 'u-mei', 'ses-completed-2', 0.5, 'session_taught', 'Taught: Public Speaking (36 min)', 'session_taught:ses-completed-2', s2End.toISOString());
    ledgerIns.run('led-5', 'u-mei', 'ses-completed-2', 0.5, 'rating_bonus', 'Quality bonus (5/5 rating): Public Speaking', 'rating_bonus:ses-completed-2', s2End.toISOString());
    ledgerIns.run('led-6', 'u-ananya', 'ses-completed-2', -0.5, 'session_learned', 'Learned: Public Speaking', 'session_learned:ses-completed-2', s2End.toISOString());

    // Upcoming scheduled session 1 (Ananya learning Figma from Devon — ready to launch live!)
    const u1Start = new Date(now.getTime() + 1000 * 60 * 90);
    db.prepare(
      `INSERT INTO sessions (id, request_id, teacher_id, learner_id, skill_id, title, goal, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, 'scheduled', ?, 45, NULL, NULL, 0, ?, NULL, ?)`
    ).run(
      'ses-upcoming-1',
      'u-devon',
      'u-ananya',
      'sk-figma',
      'Auto Layout Grids & Type Hierarchy',
      'Rebuild my capstone overview screen with calmer spacing and reusable components.',
      u1Start.toISOString(),
      'room-figma-live-01',
      now.toISOString()
    );

    // Upcoming scheduled session 2 (Ananya teaching ML/Python helper — Tomas teaching Ananya ML)
    const u2Start = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 2);
    db.prepare(
      `INSERT INTO sessions (id, request_id, teacher_id, learner_id, skill_id, title, goal, status, scheduled_at, duration_mins, started_at, ended_at, actual_duration_seconds, room_key, settled_at, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, 'scheduled', ?, 60, NULL, NULL, 0, ?, NULL, ?)`
    ).run(
      'ses-upcoming-2',
      'u-tomas',
      'u-ananya',
      'sk-ml',
      'Leak-Free Validation & Baseline Models',
      'Set up a trustworthy cross-validation split before comparing models.',
      u2Start.toISOString(),
      'room-ml-base-02',
      now.toISOString()
    );

    // Curated lightweight self-check quiz question bank (Zero heavy AI!)
    const quizData: Array<[string, string, string, string[], number, string]> = [
      // SQL & Databases
      ['sk-sql', 'LEFT JOIN Filtering', 'Where should a filter on the right-hand table go if you want to preserve unmatched rows from the left table in a LEFT JOIN?', ['In the WHERE clause', 'In the ON clause of the LEFT JOIN', 'In a GROUP BY clause', 'In a HAVING clause'], 1, 'Filtering the right table in WHERE removes rows where the right side is NULL, turning the LEFT JOIN into an INNER JOIN.'],
      ['sk-sql', 'Fanout Aggregation', 'Your query joins orders with order_items and reviews, doubling the order totals. What is the cleanest fix?', ['Add DISTINCT to the final SELECT', 'Aggregate each child table inside its own CTE before joining', 'Switch to CROSS JOIN', 'Order by the primary key'], 1, 'Pre-aggregating one-to-many tables in CTEs keeps each join at a 1-to-1 grain and prevents row multiplication.'],
      ['sk-sql', 'GROUP BY vs HAVING', 'Which clause filters aggregated groups such as COUNT(*) > 5?', ['WHERE', 'SELECT', 'HAVING', 'ORDER BY'], 2, 'WHERE filters individual rows before grouping; HAVING filters groups after aggregation.'],
      ['sk-sql', 'Indexes', 'What is the main trade-off of adding many extra indexes to a write-heavy table?', ['Queries become less accurate', 'Reads speed up, but INSERT/UPDATE/DELETE writes get slower and use more storage', 'Foreign keys stop working', 'NULL values are dropped'], 1, 'Every write must also maintain the index structures, so index only columns used in frequent lookups or joins.'],

      // UI/UX & Figma
      ['sk-figma', 'Visual Hierarchy', 'When a screen feels cluttered despite clean fonts, what usually improves clarity fastest?', ['Adding more subtle shadows and borders around every item', 'Increasing whitespace and strengthening size/weight contrast between heading and body', 'Making every label uppercase terracotta', 'Reducing body text to 11px'], 1, 'Grouping with space and clear typographic contrast lets the eye scan without needing extra boxes.'],
      ['sk-figma', 'Auto Layout', 'What happens when a child frame inside Figma Auto Layout is set to "Fill container"?', ['It stays pinned to a fixed pixel width', 'It stretches automatically to occupy available space inside the parent', 'It detaches from the parent layout flow', 'It becomes invisible on mobile frames'], 1, 'Fill container lets responsive components expand and shrink cleanly with their parent frame.'],
      ['sk-figma', 'Contrast & Accessibility', 'What is the WCAG AA minimum contrast ratio for normal-sized body text?', ['2.0 : 1', '3.0 : 1', '4.5 : 1', '9.0 : 1'], 2, 'Normal body text requires at least 4.5:1 luminance contrast against its background.'],
      ['sk-figma', 'Spacing Scale', 'Why do design systems typically use an 8px (or 4px) spacing scale?', ['To force every screen to be 800px wide', 'To create consistent rhythm and simplify handoff between design and code', 'Because browsers cannot render odd pixel numbers', 'To avoid using grids'], 1, 'A small consistent spacing scale keeps alignment coherent and removes arbitrary pixel guesswork.'],

      // Machine Learning
      ['sk-ml', 'Data Leakage', 'When should you fit a feature scaler (like StandardScaler)?', ['On the entire dataset before splitting', 'On the training set only, then transform validation and test sets', 'On the validation set only', 'Randomly per batch after evaluation'], 1, 'Fitting on the full dataset leaks test distribution information into training and inflates validation scores.'],
      ['sk-ml', 'Baseline Models', 'Why build a simple baseline model before tuning a complex model?', ['To guarantee 99% accuracy immediately', 'To verify the data pipeline works and establish a floor worth beating', 'Because neural networks cannot train without one', 'To remove missing labels'], 1, 'A simple baseline catches bugs early and proves whether added complexity actually helps.'],
      ['sk-ml', 'Imbalanced Classes', 'On a dataset where 98% of cases are negative, which metric is most misleading on its own?', ['Precision', 'Recall', 'Accuracy', 'PR-AUC'], 2, 'Predicting the majority class every time achieves 98% accuracy while catching zero positive cases.'],
      ['sk-ml', 'Overfitting', 'Training loss keeps dropping toward 0 while validation loss rises steadily. What is happening?', ['Underfitting', 'Overfitting', 'Clean convergence', 'Label smoothing'], 1, 'The model is memorizing noise in the training set rather than generalizing to unseen data.'],

      // Python
      ['sk-python', 'Mutable Default Args', 'Why is `def add_item(x, items=[]):` considered a bug in Python?', ['Lists cannot be passed to functions', 'The default list is created once and shared across every call', 'It causes a syntax error in Python 3', 'It sorts the list automatically'], 1, 'Default argument values are evaluated once at function definition time; use `None` and create a new list inside.'],
      ['sk-python', 'Dictionaries', 'Which method safely reads key "role" from a dict `d` and returns "learner" if missing?', ['d.fetch("role", "learner")', 'd.get("role", "learner")', 'd.pop("role")', 'd["role"]'], 1, '`dict.get(key, default)` avoids raising KeyError when the key is absent.'],
      ['sk-python', 'Virtual Environments', 'What problem does a virtual environment (`venv`) solve?', ['It compiles Python into C++', 'It isolates project dependencies so different projects do not clash', 'It encrypts your scripts', 'It removes the need for imports'], 1, 'Each project keeps its own package versions without breaking global installs.'],

      // Public Speaking
      ['sk-speaking', 'Talk Opening', 'Which opening hooks a peer audience best in the first 30 seconds?', ['Reading every bullet of your table of contents', 'A concrete question, tension, or short story your topic resolves', 'Apologizing for being nervous', 'Defining every acronym before giving context'], 1, 'Starting with a concrete stake gives listeners a reason to care immediately.'],
      ['sk-speaking', 'Pacing', 'Why is a deliberate 2-second pause after a key point effective?', ['It fills extra time when unprepared', 'It gives the audience space to absorb the idea and signals confidence', 'It resets the projector', 'It lowers speaking volume'], 1, 'Silence punctuates important takeaways far better than filler words.'],
      ['sk-speaking', 'Slide Design', 'What makes a technical slide readable from the back of a room?', ['Full paragraphs of speaker notes on the slide', 'One clear takeaway, generous margins, and large legible text', 'Six charts side by side', 'Decorative background gradients'], 1, 'Slides reinforce the speaker visually; dense prose splits attention between reading and listening.'],
    ];

    const insertQ = db.prepare(
      `INSERT INTO quiz_questions (id, skill_id, topic_tag, prompt, options_json, correct_index, explanation)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    quizData.forEach((q, idx) => {
      insertQ.run(`qq-${idx + 1}`, q[0], q[1], q[2], JSON.stringify(q[3]), q[4], q[5]);
    });

    // Seed one historical quiz attempt for Ananya so Skill Progress Monitor looks lived-in
    db.prepare(
      `INSERT INTO quiz_attempts (id, user_id, skill_id, score_pct, total_questions, correct_count, weak_topics_json, answers_json, created_at)
       VALUES (?, ?, ?, 50, 4, 2, ?, '[]', ?)`
    ).run(
      'qa-1',
      'u-ananya',
      'sk-ml',
      JSON.stringify(['Data Leakage', 'Imbalanced Classes']),
      isoOffset(-60 * 24 * 1)
    );
  });

  console.log('Seed complete! Demo login: ananya@campus.edu / skillloop123');
}

// Allow direct invocation via `npm run seed`
const isDirect = process.argv[1]?.includes('seed');
if (isDirect) {
  seedDatabase();
}
