import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Compass,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import { KnowledgeLibraryView } from './KnowledgeLibraryView';
import { VirtualLabsHub } from './VirtualLabsHub';
import {
  adaptPromptForEducationLevel,
  computeStudyProgress,
  type StudyTask,
} from '../../utils/ecosystemNavRules';

type LearningTab = 'homework' | 'exams' | 'labs' | 'olpe' | 'library' | 'planner';

interface OlpeTrackItem {
  id: string;
  title: string;
  provider: string;
  trackCategory: string;
  officialUrl: string;
  level: string;
  description: string;
  whyRecommended: string;
  matchScore: number;
}

interface GrowthOverview {
  growthStage: string;
  momentumScore: number;
  strengths: string[];
  nextMilestones: string[];
}

interface QuizQuestion {
  id: string;
  subject: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const DEFAULT_STUDY_TASKS: StudyTask[] = [
  {
    id: 'task-1',
    title: 'Review Calculus Chain Rule & 5 practice problems',
    subject: 'Mathematics',
    dueDate: 'Tomorrow',
    priority: 'high',
    completed: false,
  },
  {
    id: 'task-2',
    title: 'Summarize Newton’s Laws lab observations',
    subject: 'Physics',
    dueDate: 'This Week',
    priority: 'medium',
    completed: true,
  },
];

const STUDY_TASKS_KEY_PREFIX = 'olymgate_study_tasks_v1:';

function loadTasks(uid: string | null): StudyTask[] {
  if (!uid) return DEFAULT_STUDY_TASKS;
  try {
    const raw = localStorage.getItem(`${STUDY_TASKS_KEY_PREFIX}${uid}`);
    if (!raw) return DEFAULT_STUDY_TASKS;
    const parsed = JSON.parse(raw) as StudyTask[];
    return Array.isArray(parsed) ? parsed : DEFAULT_STUDY_TASKS;
  } catch {
    return DEFAULT_STUDY_TASKS;
  }
}

const CURATED_QUIZZES: Record<string, QuizQuestion[]> = {
  Physics: [
    {
      id: 'phy-1',
      subject: 'Physics',
      question: 'According to Newton’s Second Law, what happens to acceleration if net force doubles while mass stays constant?',
      options: ['Acceleration halves', 'Acceleration doubles', 'Acceleration stays the same', 'Acceleration becomes zero'],
      correctIndex: 1,
      explanation: 'Since F = m × a, a = F / m. Doubling F with constant m doubles acceleration.',
    },
    {
      id: 'phy-2',
      subject: 'Physics',
      question: 'Which quantity is conserved in an isolated system with no external net force?',
      options: ['Linear momentum', 'Temperature', 'Electric resistance', 'Surface area'],
      correctIndex: 0,
      explanation: 'Total linear momentum remains constant whenever net external force on a closed system is zero.',
    },
    {
      id: 'phy-3',
      subject: 'Physics',
      question: 'What is the SI unit of electrical resistance?',
      options: ['Volt', 'Ampere', 'Ohm', 'Watt'],
      correctIndex: 2,
      explanation: 'Resistance R = V / I is measured in Ohms (Ω).',
    },
  ],
  Mathematics: [
    {
      id: 'math-1',
      subject: 'Mathematics',
      question: 'What is the derivative of f(x) = 3x² + 5x − 2?',
      options: ['6x + 5', '3x + 5', '6x² + 5', '6x − 2'],
      correctIndex: 0,
      explanation: 'Using the power rule: d/dx(3x²) = 6x, d/dx(5x) = 5, and d/dx(−2) = 0.',
    },
    {
      id: 'math-2',
      subject: 'Mathematics',
      question: 'If log₁₀(x) = 3, what is the value of x?',
      options: ['30', '100', '1000', '3000'],
      correctIndex: 2,
      explanation: 'log₁₀(x) = 3 means 10³ = x, so x = 1000.',
    },
    {
      id: 'math-3',
      subject: 'Mathematics',
      question: 'The sum of interior angles of a convex pentagon is:',
      options: ['360°', '540°', '720°', '900°'],
      correctIndex: 1,
      explanation: 'Formula (n − 2) × 180° with n = 5 gives 3 × 180° = 540°.',
    },
  ],
  'Computer Science': [
    {
      id: 'cs-1',
      subject: 'Computer Science',
      question: 'What is the worst-case time complexity of binary search on a sorted array of n elements?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
      explanation: 'Each comparison halves the remaining search space, giving O(log n) steps.',
    },
    {
      id: 'cs-2',
      subject: 'Computer Science',
      question: 'Which data structure follows Last-In, First-Out (LIFO) ordering?',
      options: ['Queue', 'Stack', 'Hash Table', 'Binary Heap'],
      correctIndex: 1,
      explanation: 'A stack pushes and pops elements from the same top end (LIFO).',
    },
    {
      id: 'cs-3',
      subject: 'Computer Science',
      question: 'What is the main purpose of parameterized SQL queries?',
      options: ['Faster CSS rendering', 'Preventing SQL injection attacks', 'Compressing images', 'Replacing HTTPS'],
      correctIndex: 1,
      explanation: 'Parameterized queries separate SQL code from user-supplied values, blocking SQL injection.',
    },
  ],
};

interface LearningWorkspaceProps {
  onAskAi?: (prompt: string) => void;
}

export const LearningWorkspace: React.FC<LearningWorkspaceProps> = ({ onAskAi }) => {
  const { data, apiFetch } = useWorkspace();
  const activeUid = data?.isAuthenticated && data?.profile?.uid ? data.profile.uid : null;
  const [activeTab, setActiveTab] = useState<LearningTab>('homework');
  const [olpeTracks, setOlpeTracks] = useState<OlpeTrackItem[]>([]);
  const [growthReport, setGrowthReport] = useState<GrowthOverview | null>(null);
  const [olpeLoading, setOlpeLoading] = useState(false);

  // Homework Tutor state
  const [subject, setSubject] = useState('Mathematics');
  const [question, setQuestion] = useState('');
  const [attachedNote, setAttachedNote] = useState('');
  const [tutorAnswer, setTutorAnswer] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState('');

  // Exam Preparation state
  const [quizSubject, setQuizSubject] = useState<keyof typeof CURATED_QUIZZES>('Physics');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [aiPlanTopic, setAiPlanTopic] = useState('');
  const [aiRevisionPlan, setAiRevisionPlan] = useState('');
  const [planLoading, setPlanLoading] = useState(false);

  // Study Planner state
  const [tasks, setTasks] = useState<StudyTask[]>(() => loadTasks(activeUid));
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState('Mathematics');
  const [newTaskDue, setNewTaskDue] = useState('This Week');
  const [newTaskPriority, setNewTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');

  useEffect(() => {
    setTasks(loadTasks(activeUid));
    setTutorAnswer('');
    setAiRevisionPlan('');
  }, [activeUid]);

  useEffect(() => {
    if (activeTab !== 'olpe') return;
    let cancelled = false;
    setOlpeLoading(true);
    apiFetch<{ olpe?: OlpeTrackItem[]; personalGrowth?: GrowthOverview }>('/api/engines/overview')
      .then((res) => {
        if (cancelled) return;
        setOlpeTracks(Array.isArray(res.olpe) ? res.olpe : []);
        setGrowthReport(res.personalGrowth ?? null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setOlpeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, apiFetch]);

  const learningLevel = data?.profile.learningLevel ?? 'intermediate';
  const studyStats = useMemo(() => computeStudyProgress(tasks), [tasks]);

  const persistTasks = (next: StudyTask[]) => {
    setTasks(next);
    if (activeUid) {
      try {
        localStorage.setItem(`${STUDY_TASKS_KEY_PREFIX}${activeUid}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setAttachedNote(`Attached file "${file.name}":\n${text.slice(0, 3500)}`);
    } catch {
      setAttachedNote(`Attached file: ${file.name}`);
    }
  };

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = question.trim();
    if (!clean) return;
    setTutorLoading(true);
    setTutorError('');
    try {
      const adapted = adaptPromptForEducationLevel(
        `Subject: ${subject}\nQuestion: ${clean}${attachedNote ? `\n\nStudent Material:\n${attachedNote}` : ''}`,
        learningLevel
      );
      const res = await apiFetch<{ text: string }>('/api/ai/omnigen', {
        method: 'POST',
        body: JSON.stringify({
          prompt: adapted,
          aiName: 'OlymGate Tutor',
          userProfile: {
            fullName: data?.profile.fullName,
            age: data?.profile.age,
            interests: data?.profile.interests,
          },
        }),
      });
      setTutorAnswer(res.text || 'No response returned.');
    } catch (err) {
      setTutorError(err instanceof Error ? err.message : 'Unable to reach OlymGate AI right now.');
    } finally {
      setTutorLoading(false);
    }
  };

  const currentQuestions = CURATED_QUIZZES[quizSubject];
  const quizScore = useMemo(() => {
    return currentQuestions.reduce(
      (acc, q) => acc + (selectedAnswers[q.id] === q.correctIndex ? 1 : 0),
      0
    );
  }, [currentQuestions, selectedAnswers]);

  const handleGenerateRevisionPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPlanTopic.trim()) return;
    setPlanLoading(true);
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/omnigen', {
        method: 'POST',
        body: JSON.stringify({
          prompt: `Create a crisp, realistic 7-day exam revision timetable and 3 practice questions for: ${aiPlanTopic.trim()}. Student level: ${learningLevel}.`,
          aiName: 'OlymGate Exam Coach',
        }),
      });
      setAiRevisionPlan(res.text || '');
    } catch (err) {
      setAiRevisionPlan(
        err instanceof Error ? `Could not generate plan: ${err.message}` : 'Unable to generate plan.'
      );
    } finally {
      setPlanLoading(false);
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const item: StudyTask = {
      id: `task-${Date.now()}`,
      title: newTaskTitle.trim(),
      subject: newTaskSubject.trim() || 'General',
      dueDate: newTaskDue.trim() || 'This Week',
      priority: newTaskPriority,
      completed: false,
    };
    persistTasks([item, ...tasks]);
    setNewTaskTitle('');
  };

  const handleToggleTask = (id: string) => {
    persistTasks(tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  const handleDeleteTask = (id: string) => {
    persistTasks(tasks.filter((t) => t.id !== id));
  };

  const tabs: { id: LearningTab; label: string; icon: React.ReactNode }[] = [
    { id: 'homework', label: 'Homework Tutor', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'exams', label: 'Exam Prep', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'labs', label: '3D Virtual Labs', icon: <FlaskConical className="w-4 h-4" /> },
    { id: 'olpe', label: 'OLPE Paths', icon: <Compass className="w-4 h-4" /> },
    { id: 'library', label: 'Solution Memory', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'planner', label: 'Study Planner', icon: <CalendarCheck2 className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="meta-label">OlymGate Learn Hub</p>
          <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">
            Learn, Practice &amp; Master Every Subject
          </h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Adapted to your <span className="capitalize font-medium text-[var(--og-text-strong)]">{learningLevel}</span> level with step-by-step tutoring, mock quizzes, 3D labs, and study planning.
          </p>
        </div>
        <p className="text-xs font-mono tabular-nums text-[var(--og-muted)]">
          {studyStats.completed} of {studyStats.total} study tasks done ({studyStats.percent}%)
        </p>
      </div>

      {/* Focused Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Learning Workspace sections"
        className="flex flex-wrap gap-2 border-b border-[var(--og-border)] pb-3"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] text-[var(--og-text)] border border-[var(--og-border)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HOMEWORK */}
      {activeTab === 'homework' && (
        <div className="space-y-5">
          <form onSubmit={handleAskTutor} className="galaxy-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                  Step-by-Step Homework Tutor
                </h2>
                <p className="text-xs text-[var(--og-muted)]">
                  Explains reasoning clearly so you genuinely understand—never just shortcuts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="homework-subject" className="sr-only">
                  Subject
                </label>
                <select
                  id="homework-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="galaxy-input w-auto py-1.5 text-xs"
                >
                  {['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'History', 'Literature', 'Economics'].map(
                    (subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <label htmlFor="homework-question" className="sr-only">
              Enter your homework question
            </label>
            <textarea
              id="homework-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Paste your question or topic here (e.g., Solve 2x² - 7x + 3 = 0 step by step and check the roots)..."
              className="galaxy-input"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="galaxy-btn text-xs cursor-pointer">
                <Paperclip className="w-3.5 h-3.5" />
                <span>{attachedNote ? 'Notes attached' : 'Attach study text/notes'}</span>
                <input
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={handleFileAttach}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                disabled={tutorLoading || !question.trim()}
                className="galaxy-btn-primary"
              >
                {tutorLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{tutorLoading ? 'Explaining...' : 'Explain Step by Step'}</span>
              </button>
            </div>
          </form>

          {tutorError && (
            <div role="alert" className="galaxy-card p-4 border-rose-500/40 text-sm text-rose-400">
              {tutorError}
            </div>
          )}

          {tutorAnswer && (
            <section className="galaxy-card p-5 space-y-3">
              <p className="meta-label">OlymGate AI Explanation ({subject})</p>
              <AiFormattedAnswer content={tutorAnswer} />
            </section>
          )}
        </div>
      )}

      {/* TAB 2: EXAM PREPARATION */}
      {activeTab === 'exams' && (
        <div className="space-y-6">
          {/* Interactive Quick Mock Quiz */}
          <section className="galaxy-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                  Practice Mock Quiz
                </h2>
                <p className="text-xs text-[var(--og-muted)]">
                  Test your understanding with instant scoring and concept explanations.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CURATED_QUIZZES) as Array<keyof typeof CURATED_QUIZZES>).map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      setQuizSubject(subj);
                      setSelectedAnswers({});
                      setQuizSubmitted(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      quizSubject === subj
                        ? 'bg-[var(--og-accent)] text-white'
                        : 'bg-[var(--og-surface-2)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {currentQuestions.map((q, qIdx) => {
                const chosen = selectedAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2.5"
                  >
                    <p className="text-sm font-medium text-[var(--og-text-strong)]">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = chosen === optIdx;
                        const isRight = quizSubmitted && optIdx === q.correctIndex;
                        const isWrong = quizSubmitted && isPicked && optIdx !== q.correctIndex;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              if (quizSubmitted) return;
                              setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                            }}
                            className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                              isRight
                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300 font-semibold'
                                : isWrong
                                  ? 'border-rose-500 bg-rose-500/15 text-rose-300'
                                  : isPicked
                                    ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)] font-medium'
                                    : 'border-[var(--og-border)] bg-[var(--og-surface)] text-[var(--og-text)] hover:border-[var(--og-border-strong)]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <p className="text-xs text-[var(--og-muted)] pt-1">
                        <strong className="text-[var(--og-text-strong)]">Explanation:</strong>{' '}
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {quizSubmitted ? (
                <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                  Score: {quizScore} / {currentQuestions.length} ({Math.round((quizScore / currentQuestions.length) * 100)}%)
                </p>
              ) : (
                <p className="text-xs text-[var(--og-muted)]">
                  Answered {Object.keys(selectedAnswers).length} of {currentQuestions.length}
                </p>
              )}

              <div className="flex gap-2">
                {quizSubmitted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnswers({});
                      setQuizSubmitted(false);
                    }}
                    className="galaxy-btn"
                  >
                    Try Again
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={Object.keys(selectedAnswers).length === 0}
                    onClick={() => setQuizSubmitted(true)}
                    className="galaxy-btn-primary"
                  >
                    Check Answers
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* AI Exam Revision Timetable Generator */}
          <section className="galaxy-card p-5 space-y-3.5">
            <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
              AI Revision Timetable Generator
            </h2>
            <form onSubmit={handleGenerateRevisionPlan} className="flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="exam-topic-input" className="sr-only">
                Exam or syllabus topic
              </label>
              <input
                id="exam-topic-input"
                type="text"
                value={aiPlanTopic}
                onChange={(e) => setAiPlanTopic(e.target.value)}
                placeholder="Enter exam name or chapters (e.g., AP Calculus AB Units 1–4, JEE Electrostatics)..."
                className="galaxy-input flex-1"
              />
              <button
                type="submit"
                disabled={planLoading || !aiPlanTopic.trim()}
                className="galaxy-btn-primary whitespace-nowrap"
              >
                {planLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Build 7-Day Plan</span>
              </button>
            </form>
            {aiRevisionPlan && (
              <div className="pt-2 border-t border-[var(--og-border)]">
                <AiFormattedAnswer content={aiRevisionPlan} />
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: VIRTUAL LABS */}
      {activeTab === 'labs' && <VirtualLabsHub onAskAi={onAskAi} />}

      {/* TAB: OLPE SMART LEARNING TRACKS & PERSONAL GROWTH */}
      {activeTab === 'olpe' && (
        <div className="space-y-5">
          {growthReport && (
            <section className="galaxy-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="meta-label">Personal Growth Engine</p>
                  <h2 className="text-base font-semibold text-[var(--og-text-strong)] mt-0.5">
                    Stage: {growthReport.growthStage} · Momentum {growthReport.momentumScore}/100
                  </h2>
                </div>
                <span className="galaxy-chip text-xs">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Verified Activity Only</span>
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1">
                  <p className="font-semibold text-[var(--og-text-strong)]">Current Strengths</p>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--og-muted)]">
                    {growthReport.strengths.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1">
                  <p className="font-semibold text-[var(--og-text-strong)]">Recommended Next Milestones</p>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--og-muted)]">
                    {growthReport.nextMilestones.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}

          <section className="galaxy-card p-5 space-y-4">
            <div>
              <p className="meta-label">OlymGate Learning Prediction Engine (OLPE)</p>
              <h2 className="text-base font-semibold text-[var(--og-text-strong)] mt-0.5">
                Transparent Learning Paths &amp; Verified Educational Providers
              </h2>
              <p className="text-xs text-[var(--og-muted)] mt-0.5">
                Ranked transparently from your interests, goals, and education level. Update your goals in OAIE Controls or Profile anytime.
              </p>
            </div>

            {olpeLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--og-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
                <span>Preparing OLPE study recommendations...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {olpeTracks.map((track) => (
                  <article
                    key={track.id}
                    className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[var(--og-accent)]">{track.provider}</span>
                        <span className="font-mono text-[var(--og-muted)]">
                          Match {track.matchScore}%
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                        {track.title}
                      </h3>
                      <p className="text-xs text-[var(--og-text)] leading-relaxed">
                        {track.description}
                      </p>
                      <p className="text-[11px] text-[var(--og-muted)] pt-1">
                        {track.whyRecommended}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--og-border)]">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--og-muted)]">
                        {track.trackCategory}
                      </span>
                      <a
                        href={track.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--og-accent)] hover:underline"
                      >
                        <span>Visit Official Site</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: SOLUTION MEMORY & NOTES */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--og-muted)] px-1">
            <span className="font-semibold text-[var(--og-text-strong)]">Source labels:</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-medium">
              Verified Resource
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 font-medium">
              Peer Contribution
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 font-medium">
              AI Suggestion
            </span>
          </div>
          <div className="og-legacy-wrap">
            <KnowledgeLibraryView />
          </div>
        </div>
      )}

      {/* TAB 4: STUDY PLANNER */}
      {activeTab === 'planner' && (
        <div className="space-y-5">
          <section className="galaxy-card p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-[var(--og-text-strong)]">Study Plan Progress</span>
              <span className="font-mono tabular-nums text-[var(--og-accent)] font-semibold">
                {studyStats.completed}/{studyStats.total} ({studyStats.percent}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--og-bg)] overflow-hidden border border-[var(--og-border)]">
              <div
                className="h-full bg-[var(--og-accent)] transition-all duration-300"
                style={{ width: `${studyStats.percent}%` }}
              />
            </div>
          </section>

          <form onSubmit={handleAddTask} className="galaxy-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">Add Study Task</h2>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Task title (e.g., Practice 10 organic chemistry reactions)"
                className="galaxy-input sm:col-span-5"
              />
              <input
                type="text"
                value={newTaskSubject}
                onChange={(e) => setNewTaskSubject(e.target.value)}
                placeholder="Subject"
                className="galaxy-input sm:col-span-3"
              />
              <input
                type="text"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                placeholder="Due date"
                className="galaxy-input sm:col-span-2"
              />
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as 'high' | 'medium' | 'low')}
                className="galaxy-input sm:col-span-2"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="galaxy-btn-primary text-xs">
                <Plus className="w-4 h-4" />
                <span>Add Task</span>
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="galaxy-card px-4 py-3 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => handleToggleTask(task.id)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-[var(--og-muted)] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        task.completed
                          ? 'line-through text-[var(--og-muted)]'
                          : 'text-[var(--og-text-strong)]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-xs text-[var(--og-muted)]">
                      {task.subject} · {task.dueDate} · Priority: {task.priority}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteTask(task.id)}
                  className="p-2 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                  aria-label={`Delete ${task.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
