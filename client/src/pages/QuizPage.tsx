import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../api';
import type { MatchCandidate } from '../types';

interface QuizSummary {
  skillId: string;
  skillName: string;
  category: string;
  questionCount: number;
  bestScore: number | null;
  attemptCount: number;
}

interface QuizQuestion {
  id: string;
  topicTag: string;
  prompt: string;
  options: string[];
}

interface QuizResult {
  scorePct: number;
  totalQuestions: number;
  correctCount: number;
  passed: boolean;
  weakTopics: string[];
  review: Array<{
    questionId: string;
    topicTag: string;
    prompt: string;
    selectedIndex: number;
    correctIndex: number;
    correct: boolean;
    explanation: string;
  }>;
  suggestedMentors: MatchCandidate[];
}

export function QuizPage() {
  const { skillId } = useParams();
  const navigate = useNavigate();

  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [skillMeta, setSkillMeta] = useState<{ id: string; name: string; category: string } | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setResult(null);
    setAnswers({});
    setError('');
    setLoading(true);
    if (!skillId) {
      api<{ quizzes: QuizSummary[] }>('/quizzes')
        .then((res) => setQuizzes(res.quizzes))
        .finally(() => setLoading(false));
    } else {
      api<{ skill: { id: string; name: string; category: string }; questions: QuizQuestion[] }>(`/quizzes/${skillId}`)
        .then((res) => {
          setSkillMeta(res.skill);
          setQuestions(res.questions);
        })
        .catch((err) => setError((err as Error).message))
        .finally(() => setLoading(false));
    }
  }, [skillId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillId) return;
    if (Object.keys(answers).length < questions.length) {
      setError('Answer all questions before submitting.');
      return;
    }
    setError('');
    try {
      const res = await api<QuizResult>('/quizzes/submit', {
        method: 'POST',
        body: JSON.stringify({
          skillId,
          answers: questions.map((q) => ({ questionId: q.id, selectedIndex: answers[q.id] })),
        }),
      });
      setResult(res);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (loading) return <div className="mx-auto max-w-[1100px] px-4 py-12"><div className="h-40 animate-pulse rounded-xl bg-[var(--surface-muted)]" /></div>;

  if (!skillId) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-8 md:px-6 md:py-10">
        <h1 className="font-display text-[28px] font-extrabold tracking-[-0.02em] text-[var(--ink)] md:text-[34px]">
          Self-check quizzes
        </h1>
        <p className="mt-1 max-w-[60ch] text-[15px] text-[var(--muted)]">
          Optional curated checks that update your Skill Profile mastery. Score below 65% and we point you straight to the weak topic and peer mentors.
        </p>

        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((q) => (
            <div key={q.skillId} className="edu-card edu-card-interactive flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="edu-badge edu-badge-neutral">{q.category}</span>
                {q.bestScore !== null && (
                  <span className={`edu-badge font-mono-num ${q.bestScore >= 65 ? 'edu-badge-success' : 'edu-badge-danger'}`}>
                    Best {q.bestScore}%
                  </span>
                )}
              </div>
              <h2 className="mt-3 font-display text-[19px] font-bold text-[var(--ink)]">{q.skillName}</h2>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                {q.questionCount} questions · {q.attemptCount} {q.attemptCount === 1 ? 'attempt' : 'attempts'}
              </p>
              <div className="mt-auto pt-5">
                <Link to={`/quizzes/${q.skillId}`} className="edu-btn-primary w-full min-h-[38px] text-[13px]">
                  {q.attemptCount > 0 ? 'Retake check' : 'Start self-check'}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[820px] px-4 py-8 md:px-6 md:py-10">
      <button type="button" onClick={() => navigate('/quizzes')} className="edu-btn-ghost mb-4 px-0">
        <ArrowLeft size={15} /> All self-checks
      </button>

      <div className="edu-card p-6 md:p-8">
        <span className="edu-badge edu-badge-brand">{skillMeta?.category} · Self-check</span>
        <h1 className="mt-2 font-display text-[28px] font-extrabold text-[var(--ink)]">{skillMeta?.name}</h1>

        {!result ? (
          <form onSubmit={handleSubmit} className="mt-8 space-y-7">
            {questions.map((q, idx) => (
              <fieldset key={q.id} className="border-b pb-7 last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
                  Question {idx + 1} · {q.topicTag}
                </p>
                <legend className="mt-1.5 font-display text-[18px] font-semibold text-[var(--ink)]">{q.prompt}</legend>
                <div className="mt-4 space-y-2">
                  {q.options.map((opt, optIdx) => (
                    <label
                      key={opt}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-[14px] transition-colors ${
                        answers[q.id] === optIdx
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)] font-medium'
                          : 'border-[var(--border)] bg-white hover:bg-[var(--bg)]'
                      }`}
                    >
                      <input type="radio" name={q.id} checked={answers[q.id] === optIdx} onChange={() => setAnswers((p) => ({ ...p, [q.id]: optIdx }))} className="mt-0.5 accent-[var(--brand)]" />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            {error && <p className="text-[14px] font-medium text-[var(--danger)]">{error}</p>}
            <button type="submit" className="edu-btn-primary">Submit answers</button>
          </form>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="rounded-xl bg-[var(--bg)] p-6">
              <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">Saved to profile</p>
              <p className={`font-mono-num mt-1 text-[42px] font-extrabold ${result.passed ? 'text-[var(--success)]' : 'text-[var(--brand)]'}`}>
                {result.scorePct}%
              </p>
              <p className="text-[15px] text-[var(--ink-soft)]">
                {result.correctCount} of {result.totalQuestions} correct.
              </p>
              {!result.passed && result.weakTopics.length > 0 && (
                <div className="mt-4 rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] p-4">
                  <p className="text-[13px] font-bold text-[var(--brand)]">Suggested follow-up</p>
                  <p className="mt-1 text-[14px] text-[var(--ink)]">Revisit: <strong>{result.weakTopics.join(', ')}</strong></p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link to={`/skills/${skillMeta?.id}`} className="edu-btn-primary min-h-[36px] text-[13px]">Book peer session</Link>
                    <Link to="/requests" className="edu-btn-secondary min-h-[36px] text-[13px]">Post request</Link>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {result.review.map((r) => (
                <div key={r.questionId} className="rounded-lg border p-4" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.05em]">
                    {r.correct ? <CheckCircle2 size={15} className="text-[var(--success)]" /> : <XCircle size={15} className="text-[var(--danger)]" />}
                    <span className={r.correct ? 'text-[var(--success)]' : 'text-[var(--danger)]'}>{r.topicTag}</span>
                  </div>
                  <p className="mt-1.5 font-semibold text-[var(--ink)]">{r.prompt}</p>
                  <p className="mt-1 text-[13px] text-[var(--muted)]">{r.explanation}</p>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => { setResult(null); setAnswers({}); }} className="edu-btn-secondary">Try again</button>
              <Link to="/dashboard" className="edu-btn-primary">Back to dashboard</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
