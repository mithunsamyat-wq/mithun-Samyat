import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateDigitalSkillBadges,
  groupTimelineTasks,
  type TimelineTaskItem,
} from './skillBadgesRules.ts';

test('awards Mission Finisher and AI & STEM Architect badges when a student completes an AI/robotics mission', () => {
  const res = evaluateDigitalSkillBadges({
    missions: [
      {
        id: 'm-1',
        title: 'Build an autonomous robotics prototype',
        objective: 'Design and test a solar-powered autonomous rover',
        status: 'completed',
        progressPct: 100,
        requiredKnowledge: ['Robotics', 'Embedded AI'],
        milestones: [
          { id: 's1', title: 'Design chassis', done: true },
          { id: 's2', title: 'Wire sensors', done: true },
          { id: 's3', title: 'Test navigation', done: true },
          { id: 's4', title: 'Benchmark battery', done: true },
          { id: 's5', title: 'Publish report', done: true },
        ],
      },
    ],
    projects: [],
    timelineTasks: [],
    nowIso: '2026-12-08T12:00:00.000Z',
  });

  const earnedIds = new Set(res.earnedBadges.map((b) => b.id));
  assert.ok(earnedIds.has('mission-finisher'));
  assert.ok(earnedIds.has('milestone-sprinter'));
  assert.ok(earnedIds.has('ai-stem-pioneer'));
  assert.equal(earnedIds.has('project-builder'), false);
  assert.equal(res.summary.earnedCount, 3);
  assert.equal(res.summary.completedMissionsCount, 1);
  assert.ok(res.newlyEarnedIds.includes('mission-finisher'));

  const missionFinisher = res.earnedBadges.find((b) => b.id === 'mission-finisher');
  assert.equal(missionFinisher?.triggerLabel, 'Mission: Build an autonomous robotics prototype');
  assert.equal(missionFinisher?.earnedAt, '2026-12-08T12:00:00.000Z');
});

test('awards Project Builder and Prototype Shipper badges when a student ships a prototype project', () => {
  const res = evaluateDigitalSkillBadges({
    missions: [],
    projects: [
      {
        id: 42,
        title: 'Solar Microgrid Monitor',
        field: 'Energy Engineering',
        stage: 'prototype',
      },
    ],
  });

  const earnedIds = new Set(res.earnedBadges.map((b) => b.id));
  assert.ok(earnedIds.has('project-builder'));
  assert.ok(earnedIds.has('prototype-shipper'));
  assert.ok(earnedIds.has('ai-stem-pioneer'));
  assert.equal(res.summary.completedProjectsCount, 1);
});

test('awards Timeline Master badge after completing 3 timeline tasks and preserves existing persisted grants', () => {
  const tasks: TimelineTaskItem[] = [
    {
      id: 't1',
      title: 'Review calculus notes',
      notes: '',
      dueDate: '2026-12-08',
      dueTime: '09:00',
      category: 'study',
      priority: 'high',
      status: 'completed',
      createdAt: '2026-12-08T08:00:00.000Z',
      completedAt: '2026-12-08T09:15:00.000Z',
    },
    {
      id: 't2',
      title: 'Test robotics sensor',
      notes: '',
      dueDate: '2026-12-08',
      dueTime: '11:00',
      category: 'mission',
      priority: 'medium',
      status: 'completed',
      createdAt: '2026-12-08T08:00:00.000Z',
      completedAt: '2026-12-08T11:30:00.000Z',
    },
    {
      id: 't3',
      title: 'Push project demo',
      notes: '',
      dueDate: '2026-12-09',
      dueTime: '14:00',
      category: 'project',
      priority: 'high',
      status: 'completed',
      createdAt: '2026-12-08T08:00:00.000Z',
      completedAt: '2026-12-08T12:00:00.000Z',
    },
    {
      id: 't4',
      title: 'Prepare demo slides',
      notes: '',
      dueDate: '2026-12-10',
      dueTime: '16:00',
      category: 'project',
      priority: 'low',
      status: 'pending',
      createdAt: '2026-12-08T08:00:00.000Z',
    },
  ];

  const grouped = groupTimelineTasks(tasks, '2026-12-08');
  assert.equal(grouped.completed.length, 3);
  assert.equal(grouped.upcoming.length, 1);
  assert.equal(grouped.today.length, 0);

  const res = evaluateDigitalSkillBadges({
    missions: [],
    projects: [],
    timelineTasks: tasks,
    existingGrants: [
      {
        badgeId: 'mission-finisher',
        earnedAt: '2026-12-01T10:00:00.000Z',
        triggerLabel: 'Mission: Earlier Completed Goal',
      },
    ],
  });

  const earnedIds = new Set(res.earnedBadges.map((b) => b.id));
  assert.ok(earnedIds.has('timeline-disciplinarian'));
  assert.ok(earnedIds.has('mission-finisher'));
  // Already granted badge must not re-fire as newlyEarned
  assert.equal(res.newlyEarnedIds.includes('mission-finisher'), false);
  assert.equal(res.newlyEarnedIds.includes('timeline-disciplinarian'), true);
});
