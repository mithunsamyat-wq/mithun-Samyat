import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Loader2,
  Plus,
  Rocket,
  Sparkles,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { EcosystemSection } from '../../types/olymgate';
import type { MissionRecord } from '../../server/invisibleIntelligence';
import {
  evaluateDigitalSkillBadges,
  groupTimelineTasks,
  type EvaluatedSkillBadge,
  type TimelineTaskItem,
} from '../../utils/skillBadgesRules';

const STARTER_GOALS = [
  'Build an autonomous robotics prototype',
  'Prepare for final physics & calculus exams',
  'Find and apply for STEM scholarships',
  'Launch a student study-tools venture',
];

const GUEST_TASKS_STORAGE_KEY = 'olymgate_guest_timeline_tasks_v1';
const GUEST_MISSIONS_STORAGE_KEY = 'olymgate_guest_missions_v1';

interface MissionsWorkspaceProps {
  onNavigate: (section: EcosystemSection) => void;
  onAskAi: (prompt: string) => void;
}

export const MissionsWorkspace: React.FC<MissionsWorkspaceProps> = ({
  onNavigate,
  onAskAi,
}) => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const isGuest = !data?.profile?.uid || data.profile.uid.startsWith('guest');
  const [activeTab, setActiveTab] = useState<'missions' | 'timeline'>('missions');

  // --- Missions State ---
  const [missions, setMissions] = useState<MissionRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [situationInput, setSituationInput] = useState('');
  const [resultsDraft, setResultsDraft] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newlyUnlockedBadges, setNewlyUnlockedBadges] = useState<EvaluatedSkillBadge[]>([]);

  // --- Timeline & Tasks State (Gemini / ChatGPT Style) ---
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [tasks, setTasks] = useState<TimelineTaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskDate, setTaskDate] = useState(todayIso);
  const [taskTime, setTaskTime] = useState('17:00');
  const [taskCategory, setTaskCategory] = useState<TimelineTaskItem['category']>('study');
  const [taskPriority, setTaskPriority] = useState<TimelineTaskItem['priority']>('medium');
  const [creatingTask, setCreatingTask] = useState(false);

  const loadMissions = useCallback(async () => {
    try {
      if (isGuest) {
        const raw = localStorage.getItem(GUEST_MISSIONS_STORAGE_KEY);
        const parsed: MissionRecord[] = raw ? JSON.parse(raw) : [];
        setMissions(Array.isArray(parsed) ? parsed : []);
        if (parsed.length > 0) {
          setSelectedId((prev) => (prev && parsed.some((m) => m.id === prev) ? prev : parsed[0].id));
        }
      } else {
        const res = await apiFetch<{ missions: MissionRecord[] }>('/api/missions');
        const list = Array.isArray(res.missions) ? res.missions : [];
        setMissions(list);
        if (list.length > 0) {
          setSelectedId((prev) => (prev && list.some((m) => m.id === prev) ? prev : list[0].id));
        }
      }
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isGuest]);

  const loadTimelineTasks = useCallback(async () => {
    try {
      if (isGuest) {
        const raw = localStorage.getItem(GUEST_TASKS_STORAGE_KEY);
        const parsed: TimelineTaskItem[] = raw ? JSON.parse(raw) : [];
        setTasks(Array.isArray(parsed) ? parsed : []);
      } else {
        const res = await apiFetch<{ tasks: TimelineTaskItem[] }>('/api/timeline-tasks');
        setTasks(Array.isArray(res.tasks) ? res.tasks : []);
      }
    } catch {
      // keep existing state
    } finally {
      setTasksLoading(false);
    }
  }, [apiFetch, isGuest]);

  useEffect(() => {
    void loadMissions();
    void loadTimelineTasks();
  }, [loadMissions, loadTimelineTasks]);

  const activeMission = missions.find((m) => m.id === selectedId) ?? missions[0] ?? null;

  useEffect(() => {
    setResultsDraft(activeMission?.resultsNote ?? '');
  }, [activeMission?.id, activeMission?.resultsNote]);

  const persistGuestMissions = (next: MissionRecord[]) => {
    try {
      localStorage.setItem(GUEST_MISSIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage limits
    }
  };

  const persistGuestTasks = (next: TimelineTaskItem[]) => {
    try {
      localStorage.setItem(GUEST_TASKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage limits
    }
  };

  const checkGuestBadgesDiff = (
    prevMissions: MissionRecord[],
    nextMissions: MissionRecord[],
    prevTasks: TimelineTaskItem[],
    nextTasks: TimelineTaskItem[]
  ) => {
    const before = new Set(
      evaluateDigitalSkillBadges({ missions: prevMissions, projects: [], timelineTasks: prevTasks })
        .earnedBadges.map((b) => b.id)
    );
    const after = evaluateDigitalSkillBadges({
      missions: nextMissions,
      projects: [],
      timelineTasks: nextTasks,
    });
    const unlocked = after.earnedBadges.filter((b) => !before.has(b.id));
    if (unlocked.length > 0) setNewlyUnlockedBadges(unlocked);
  };

  const handleCreateMission = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGoal = goalInput.trim();
    if (!cleanGoal || creating) return;
    setCreating(true);
    setStatus(null);
    try {
      if (isGuest) {
        const now = new Date().toISOString();
        const guestMission: MissionRecord = {
          id: `mission-${Date.now()}`,
          userUid: data?.profile?.uid || 'guest-preview',
          title: cleanGoal.slice(0, 72),
          objective: `Plan, build, and verify measurable results for: ${cleanGoal}`,
          currentSituation: situationInput.trim() || 'Starting fresh with OMNARIS guidance.',
          requiredKnowledge: ['Core Fundamentals', 'System Architecture', 'Verification & Testing'],
          recommendedActions: [
            'Define exact scope and deliverable criteria',
            'Break down into daily Timeline tasks',
            'Document working outcomes in your Profile',
          ],
          milestones: [
            { id: 'ms-1', title: 'Scope core goal & requirements', done: false },
            { id: 'ms-2', title: 'Gather study resources & references', done: false },
            { id: 'ms-3', title: 'Build initial working prototype / solution', done: false },
            { id: 'ms-4', title: 'Test, refine & record results', done: false },
          ],
          relevantPeople: [],
          availableResources: [],
          relevantOpportunities: [],
          progressPct: 0,
          status: 'active',
          resultsNote: '',
          createdAt: now,
          updatedAt: now,
        };
        const nextList = [guestMission, ...missions];
        setMissions(nextList);
        persistGuestMissions(nextList);
        setSelectedId(guestMission.id);
        setGoalInput('');
        setSituationInput('');
        setStatus({
          type: 'success',
          text: `Mission "${guestMission.title}" created! Complete all milestones to unlock Digital Skill Badges in your Profile.`,
        });
      } else {
        const res = await apiFetch<{ mission: MissionRecord }>('/api/missions/generate', {
          method: 'POST',
          body: JSON.stringify({
            goal: cleanGoal,
            currentSituation: situationInput.trim(),
          }),
        });
        setGoalInput('');
        setSituationInput('');
        setMissions((prev) => [res.mission, ...prev]);
        setSelectedId(res.mission.id);
        setStatus({
          type: 'success',
          text: `Mission "${res.mission.title}" created with structured milestones and action steps.`,
        });
      }
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create mission right now.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleMilestone = async (mission: MissionRecord, milestoneId: string) => {
    const nextMilestones = mission.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const doneCount = nextMilestones.filter((m) => m.done).length;
    const progressPct =
      nextMilestones.length > 0 ? Math.round((doneCount / nextMilestones.length) * 100) : 0;
    const nextStatus: 'active' | 'completed' = progressPct === 100 ? 'completed' : 'active';

    try {
      if (isGuest) {
        const updatedMission: MissionRecord = {
          ...mission,
          milestones: nextMilestones,
          progressPct,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
        const nextList = missions.map((item) => (item.id === mission.id ? updatedMission : item));
        checkGuestBadgesDiff(missions, nextList, tasks, tasks);
        setMissions(nextList);
        persistGuestMissions(nextList);
        return;
      }

      const res = await apiFetch<{
        mission: MissionRecord;
        newlyAwardedBadges?: EvaluatedSkillBadge[];
      }>(`/api/missions/${encodeURIComponent(mission.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ milestones: nextMilestones }),
      });
      setMissions((prev) => prev.map((item) => (item.id === mission.id ? res.mission : item)));
      if (res.newlyAwardedBadges && res.newlyAwardedBadges.length > 0) {
        setNewlyUnlockedBadges(res.newlyAwardedBadges);
        await refreshWorkspace();
      }
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update milestone.',
      });
    }
  };

  const handleSaveResults = async () => {
    if (!activeMission) return;
    try {
      if (isGuest) {
        const updatedMission = {
          ...activeMission,
          resultsNote: resultsDraft,
          updatedAt: new Date().toISOString(),
        };
        const nextList = missions.map((item) =>
          item.id === activeMission.id ? updatedMission : item
        );
        setMissions(nextList);
        persistGuestMissions(nextList);
        setStatus({ type: 'success', text: 'Mission results & learnings saved.' });
        return;
      }
      const res = await apiFetch<{ mission: MissionRecord }>(
        `/api/missions/${encodeURIComponent(activeMission.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ resultsNote: resultsDraft }),
        }
      );
      setMissions((prev) => prev.map((item) => (item.id === activeMission.id ? res.mission : item)));
      setStatus({ type: 'success', text: 'Mission results & learnings saved.' });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save mission results.',
      });
    }
  };

  const handleDeleteMission = async (missionId: string) => {
    try {
      if (isGuest) {
        const nextList = missions.filter((m) => m.id !== missionId);
        setMissions(nextList);
        persistGuestMissions(nextList);
        if (selectedId === missionId) setSelectedId(null);
        return;
      }
      await apiFetch(`/api/missions/${encodeURIComponent(missionId)}`, { method: 'DELETE' });
      setMissions((prev) => prev.filter((m) => m.id !== missionId));
      if (selectedId === missionId) setSelectedId(null);
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete mission.',
      });
    }
  };

  const handlePromoteToInnovationLab = async (mission: MissionRecord) => {
    setPublishing(true);
    setStatus(null);
    try {
      const res = await apiFetch<{ newlyAwardedBadges?: EvaluatedSkillBadge[] }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: mission.title,
          field: mission.requiredKnowledge[0] || 'Interdisciplinary',
          problemStatement: mission.objective,
          solutionSummary:
            mission.resultsNote.trim() || mission.recommendedActions.join(' '),
          stage: mission.progressPct >= 60 ? 'prototype' : 'concept',
        }),
      });
      await refreshWorkspace();
      if (res.newlyAwardedBadges && res.newlyAwardedBadges.length > 0) {
        setNewlyUnlockedBadges(res.newlyAwardedBadges);
      }
      setStatus({
        type: 'success',
        text: `Published "${mission.title}" to Create → Innovation Lab.`,
      });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not publish mission.',
      });
    } finally {
      setPublishing(false);
    }
  };

  // --- Timeline & Tasks Handlers ---
  const handleAddTimelineTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = taskTitle.trim();
    if (!cleanTitle || creatingTask) return;
    setCreatingTask(true);
    setStatus(null);
    try {
      if (isGuest) {
        const nextTask: TimelineTaskItem = {
          id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          notes: taskNotes.trim(),
          dueDate: taskDate || todayIso,
          dueTime: taskTime || '17:00',
          category: taskCategory,
          priority: taskPriority,
          status: 'pending',
          linkedMissionId: activeMission?.id ?? null,
          createdAt: new Date().toISOString(),
          completedAt: null,
        };
        const nextTasks = [nextTask, ...tasks];
        setTasks(nextTasks);
        persistGuestTasks(nextTasks);
        setTaskTitle('');
        setTaskNotes('');
      } else {
        const res = await apiFetch<{ task: TimelineTaskItem }>('/api/timeline-tasks', {
          method: 'POST',
          body: JSON.stringify({
            title: cleanTitle,
            notes: taskNotes.trim(),
            dueDate: taskDate || todayIso,
            dueTime: taskTime || '17:00',
            category: taskCategory,
            priority: taskPriority,
            linkedMissionId: activeMission?.id ?? null,
          }),
        });
        setTasks((prev) => [res.task, ...prev]);
        setTaskTitle('');
        setTaskNotes('');
      }
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to add timeline task.',
      });
    } finally {
      setCreatingTask(false);
    }
  };

  const handleToggleTaskComplete = async (task: TimelineTaskItem) => {
    const nextStatus: TimelineTaskItem['status'] =
      task.status === 'completed' ? 'pending' : 'completed';
    try {
      if (isGuest) {
        const updatedTask: TimelineTaskItem = {
          ...task,
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? new Date().toISOString() : null,
        };
        const nextTasks = tasks.map((t) => (t.id === task.id ? updatedTask : t));
        checkGuestBadgesDiff(missions, missions, tasks, nextTasks);
        setTasks(nextTasks);
        persistGuestTasks(nextTasks);
        return;
      }

      const res = await apiFetch<{
        task: TimelineTaskItem;
        newlyAwardedBadges?: EvaluatedSkillBadge[];
      }>(`/api/timeline-tasks/${encodeURIComponent(task.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
      if (res.newlyAwardedBadges && res.newlyAwardedBadges.length > 0) {
        setNewlyUnlockedBadges(res.newlyAwardedBadges);
        await refreshWorkspace();
      }
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update task.',
      });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      if (isGuest) {
        const nextTasks = tasks.filter((t) => t.id !== taskId);
        setTasks(nextTasks);
        persistGuestTasks(nextTasks);
        return;
      }
      await apiFetch(`/api/timeline-tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete task.',
      });
    }
  };

  const groupedTasks = useMemo(() => groupTimelineTasks(tasks, todayIso), [tasks, todayIso]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="meta-label">Problem → Timeline → Achievement</p>
          <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">Missions &amp; Timeline Tasks</h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Plan goals, schedule daily tasks on your timeline, and automatically earn Digital Skill Badges on your profile.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Missions and Timeline switcher"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'missions'}
            onClick={() => setActiveTab('missions')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'missions'
                ? 'bg-[var(--og-accent)] text-white'
                : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Missions ({missions.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'timeline'}
            onClick={() => setActiveTab('timeline')}
            data-testid="tab-timeline-tasks"
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'timeline'
                ? 'bg-[var(--og-accent)] text-white'
                : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Timeline &amp; Tasks ({tasks.length})</span>
          </button>
        </div>
      </div>

      {/* Live Digital Skill Badge Unlock Banner */}
      {newlyUnlockedBadges.length > 0 && (
        <div
          role="status"
          data-testid="badge-unlocked-banner"
          className="galaxy-card p-4 border-emerald-500/45 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-emerald-200">
                Digital Skill Badge Unlocked: {newlyUnlockedBadges.map((b) => b.title).join(', ')}
              </p>
              <p className="text-xs text-emerald-300/85">
                Added to your verified Student Profile (+
                {newlyUnlockedBadges.reduce((s, b) => s + b.xpReward, 0)} XP).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="galaxy-btn-primary text-xs"
            >
              <span>View in Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setNewlyUnlockedBadges([])}
              className="galaxy-btn text-xs"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {status && (
        <div
          role="status"
          className={`galaxy-card px-4 py-3 text-xs ${
            status.type === 'success'
              ? 'border-emerald-500/40 text-emerald-300'
              : 'border-rose-500/40 text-rose-300'
          }`}
        >
          {status.text}
        </div>
      )}

      {/* ==================== TAB 1: TIMELINE & TASKS (GEMINI / CHATGPT STYLE) ==================== */}
      {activeTab === 'timeline' ? (
        <div className="space-y-6">
          <form onSubmit={handleAddTimelineTask} className="galaxy-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--og-text-strong)]">
                <CalendarClock className="w-4 h-4 text-[var(--og-accent)]" />
                <span>Schedule a Timeline Task</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAskAi(
                    'Create a focused 7-day study and project execution timeline for me with specific daily tasks and durations.'
                  )
                }
                className="text-xs text-[var(--og-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask OMNARIS to Draft Schedule</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <label htmlFor="timeline-task-title" className="sr-only">
                  Task title
                </label>
                <input
                  id="timeline-task-title"
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Add a scheduled task (e.g., Finish robotics motor test)"
                  className="galaxy-input"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="timeline-task-date" className="sr-only">
                  Due date
                </label>
                <input
                  id="timeline-task-date"
                  type="date"
                  value={taskDate}
                  onChange={(e) => setTaskDate(e.target.value)}
                  className="galaxy-input"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="timeline-task-time" className="sr-only">
                  Due time
                </label>
                <input
                  id="timeline-task-time"
                  type="time"
                  value={taskTime}
                  onChange={(e) => setTaskTime(e.target.value)}
                  className="galaxy-input"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-6">
                <input
                  type="text"
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder="Optional notes, deliverable, or checklist detail..."
                  className="galaxy-input"
                />
              </div>
              <div className="md:col-span-2">
                <select
                  aria-label="Task category"
                  value={taskCategory}
                  onChange={(e) =>
                    setTaskCategory(e.target.value as TimelineTaskItem['category'])
                  }
                  className="galaxy-input capitalize"
                >
                  <option value="study">Study</option>
                  <option value="mission">Mission</option>
                  <option value="project">Project</option>
                  <option value="research">Research</option>
                  <option value="personal">Personal</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <select
                  aria-label="Task priority"
                  value={taskPriority}
                  onChange={(e) =>
                    setTaskPriority(e.target.value as TimelineTaskItem['priority'])
                  }
                  className="galaxy-input capitalize"
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={creatingTask || !taskTitle.trim()}
                  className="galaxy-btn-primary w-full text-xs whitespace-nowrap"
                >
                  {creatingTask ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>Add Task</span>
                </button>
              </div>
            </div>
          </form>

          {tasksLoading ? (
            <div className="galaxy-card p-8 flex items-center justify-center gap-2 text-sm text-[var(--og-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
              <span>Loading your timeline…</span>
            </div>
          ) : tasks.length === 0 ? (
            <section className="galaxy-card p-8 text-center space-y-2.5">
              <CalendarClock className="w-8 h-8 mx-auto text-[var(--og-accent)]" />
              <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                Your Timeline is clear
              </h2>
              <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto">
                Schedule study blocks, mission steps, or project deadlines above. Completing 3 timeline tasks automatically unlocks the <strong>Timeline Master</strong> Digital Skill Badge in your Profile.
              </p>
            </section>
          ) : (
            <div className="space-y-6">
              {(
                [
                  { key: 'today', label: 'Today & Due Now', items: groupedTasks.today, dot: '#ff6b00' },
                  { key: 'upcoming', label: 'Upcoming Timeline', items: groupedTasks.upcoming, dot: '#38bdf8' },
                  { key: 'completed', label: 'Completed Milestones', items: groupedTasks.completed, dot: '#10b981' },
                ] as const
              ).map(
                (group) =>
                  group.items.length > 0 && (
                    <section key={group.key} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: group.dot }}
                          />
                          <span>{group.label}</span>
                          <span className="text-xs font-mono text-[var(--og-muted)]">
                            ({group.items.length})
                          </span>
                        </h2>
                      </div>

                      <div className="relative pl-6 border-l border-[var(--og-border-strong)] space-y-3">
                        {group.items.map((task) => {
                          const done = task.status === 'completed';
                          return (
                            <div
                              key={task.id}
                              data-testid={`timeline-task-${task.id}`}
                              className="relative galaxy-card p-4 flex items-start justify-between gap-3"
                            >
                              <span
                                className="absolute -left-[29px] top-5 w-2.5 h-2.5 rounded-full border-2 border-[var(--og-bg)]"
                                style={{
                                  backgroundColor: done ? '#10b981' : group.dot,
                                }}
                              />

                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleTaskComplete(task)}
                                  aria-label={done ? `Mark ${task.title} pending` : `Complete ${task.title}`}
                                  className="mt-0.5 cursor-pointer shrink-0"
                                >
                                  {done ? (
                                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                                  ) : (
                                    <Circle className="w-5 h-5 text-[var(--og-muted)] hover:text-[var(--og-accent)]" />
                                  )}
                                </button>

                                <div className="min-w-0 space-y-1">
                                  <p
                                    className={`text-sm font-semibold ${
                                      done
                                        ? 'line-through text-[var(--og-muted)]'
                                        : 'text-[var(--og-text-strong)]'
                                    }`}
                                  >
                                    {task.title}
                                  </p>
                                  {task.notes && (
                                    <p className="text-xs text-[var(--og-muted)]">{task.notes}</p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--og-muted)]">
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      {task.dueDate} · {task.dueTime}
                                    </span>
                                    <span className="capitalize text-[var(--og-text)]">
                                      · {task.category}
                                    </span>
                                    <span
                                      className={`capitalize ${
                                        task.priority === 'high'
                                          ? 'text-rose-400'
                                          : task.priority === 'medium'
                                            ? 'text-amber-300'
                                            : 'text-[var(--og-muted)]'
                                      }`}
                                    >
                                      · {task.priority}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {!done && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAskAi(
                                        `Help me complete my scheduled task "${task.title}" (${task.dueDate} ${task.dueTime}). Give me a fast step-by-step action plan.`
                                      )
                                    }
                                    className="galaxy-btn py-1 px-2.5 text-[11px]"
                                  >
                                    <Sparkles className="w-3 h-3 text-[var(--og-accent)]" />
                                    <span>AI Coach</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTask(task.id)}
                                  aria-label={`Delete task ${task.title}`}
                                  className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )
              )}
            </div>
          )}
        </div>
      ) : (
        /* ==================== TAB 2: MISSIONS ==================== */
        <>
          <form onSubmit={handleCreateMission} className="galaxy-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--og-text-strong)]">
              <Target className="w-4 h-4 text-[var(--og-accent)]" />
              <span>Start a New Mission</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-7">
                <label htmlFor="mission-goal-input" className="sr-only">
                  What do you want to achieve?
                </label>
                <input
                  id="mission-goal-input"
                  type="text"
                  required
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder="What do you want to achieve? (e.g., Build a solar robotics prototype)"
                  className="galaxy-input"
                />
              </div>
              <div className="md:col-span-5">
                <label htmlFor="mission-situation-input" className="sr-only">
                  Current situation (optional)
                </label>
                <input
                  id="mission-situation-input"
                  type="text"
                  value={situationInput}
                  onChange={(e) => setSituationInput(e.target.value)}
                  placeholder="Current starting point (optional)"
                  className="galaxy-input"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {STARTER_GOALS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => setGoalInput(starter)}
                    className="galaxy-chip hover:border-[var(--og-accent)] cursor-pointer transition-colors"
                  >
                    {starter}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={creating || !goalInput.trim()}
                className="galaxy-btn-primary text-xs sm:text-sm whitespace-nowrap"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>{creating ? 'Building Mission…' : 'Create Mission'}</span>
              </button>
            </div>
          </form>

          {loading ? (
            <div className="galaxy-card p-10 flex items-center justify-center gap-2 text-sm text-[var(--og-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
              <span>Loading your missions…</span>
            </div>
          ) : missions.length === 0 ? (
            <section className="galaxy-card p-8 text-center space-y-3">
              <Target className="w-8 h-8 mx-auto text-[var(--og-accent)]" />
              <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                No active missions yet
              </h2>
              <p className="text-sm text-[var(--og-muted)] max-w-md mx-auto">
                Pick one of the quick goals above or enter your own. Complete all milestones of a mission to automatically unlock Digital Skill Badges in your Profile.
              </p>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Mission List */}
              <aside className="lg:col-span-4 space-y-2.5">
                {missions.map((mission) => {
                  const selected = activeMission?.id === mission.id;
                  return (
                    <div
                      key={mission.id}
                      className={`galaxy-card p-4 transition-colors ${
                        selected ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(mission.id)}
                          className="text-left flex-1 min-w-0 cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-[var(--og-text-strong)] line-clamp-2">
                            {mission.title}
                          </p>
                          <p className="mt-1 text-xs text-[var(--og-muted)] font-mono">
                            {mission.progressPct}% complete · {mission.status}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMission(mission.id)}
                          aria-label={`Delete mission ${mission.title}`}
                          className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="mt-2.5 h-1.5 rounded-full bg-[var(--og-bg)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--og-accent)] transition-all duration-300"
                          style={{ width: `${mission.progressPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </aside>

              {/* Right: Active Mission Detail Workspace */}
              {activeMission && (
                <section className="lg:col-span-8 space-y-5">
                  <div className="galaxy-card p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="meta-label">Active Mission</p>
                        <h2 className="mt-1 text-xl font-bold text-[var(--og-text-strong)]">
                          {activeMission.title}
                        </h2>
                        <p className="mt-1 text-sm text-[var(--og-text)]">{activeMission.objective}</p>
                      </div>
                      <span className="galaxy-chip font-mono font-semibold text-[var(--og-accent)]">
                        {activeMission.progressPct}% Complete
                      </span>
                    </div>

                    <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 text-xs text-[var(--og-muted)]">
                      <strong className="text-[var(--og-text-strong)]">Current Situation:</strong>{' '}
                      {activeMission.currentSituation}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi(
                            `Help me execute the next incomplete milestone for my mission "${activeMission.title}": ${activeMission.milestones.find((m) => !m.done)?.title || activeMission.objective}`
                          )
                        }
                        className="galaxy-btn-primary text-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Coach Next Milestone in AI</span>
                      </button>
                      <button
                        type="button"
                        disabled={publishing || isGuest}
                        onClick={() => void handlePromoteToInnovationLab(activeMission)}
                        className="galaxy-btn text-xs"
                      >
                        {publishing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Rocket className="w-3.5 h-3.5" />
                        )}
                        <span>Publish to Create Lab</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('profile')}
                        className="galaxy-btn text-xs"
                      >
                        <Trophy className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                        <span>View Skill Badges</span>
                      </button>
                    </div>
                  </div>

                  {/* Milestones Checklist */}
                  <div className="galaxy-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                        Actionable Milestones
                      </h3>
                      <span className="text-[11px] text-[var(--og-muted)]">
                        100% completion unlocks verified Skill Badges
                      </span>
                    </div>
                    <div className="space-y-2">
                      {activeMission.milestones.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => void handleToggleMilestone(activeMission, m.id)}
                          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-left transition-colors cursor-pointer"
                        >
                          {m.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-[var(--og-muted)] shrink-0" />
                          )}
                          <span
                            className={`text-sm ${
                              m.done
                                ? 'line-through text-[var(--og-muted)]'
                                : 'text-[var(--og-text-strong)]'
                            }`}
                          >
                            {m.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Required Knowledge & Recommended Actions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="galaxy-card p-4 space-y-2.5">
                      <p className="meta-label inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                        Required Knowledge
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--og-text)]">
                        {activeMission.requiredKnowledge.map((k) => (
                          <li key={k}>{k}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="galaxy-card p-4 space-y-2.5">
                      <p className="meta-label inline-flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                        Recommended Actions
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--og-text)]">
                        {activeMission.recommendedActions.map((act) => (
                          <li key={act}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Results & Outcomes Log */}
                  <div className="galaxy-card p-5 space-y-3">
                    <label
                      htmlFor="mission-results-note"
                      className="text-sm font-semibold text-[var(--og-text-strong)] block"
                    >
                      Results &amp; Key Learnings
                    </label>
                    <textarea
                      id="mission-results-note"
                      rows={3}
                      value={resultsDraft}
                      onChange={(e) => setResultsDraft(e.target.value)}
                      placeholder="Record what you built, test results, or reflections to keep in your portfolio..."
                      className="galaxy-input"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleSaveResults()}
                        className="galaxy-btn text-xs"
                      >
                        Save Mission Results
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
