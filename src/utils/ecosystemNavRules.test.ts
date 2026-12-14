import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ECOSYSTEM_NAV_ITEMS,
  DEFAULT_HOME_WIDGETS,
  STARTUP_STEPS,
  normalizeWorkspaceSection,
  toggleHomeWidget,
  computeStartupCompletionPct,
  computeStudyProgress,
  adaptPromptForEducationLevel,
  sanitizePublicSearchUsers,
} from './ecosystemNavRules';

test('ECOSYSTEM_NAV_ITEMS defines the exact 16 clean top-level workspaces without Voice Studio and with Portfolio last', () => {
  assert.equal(ECOSYSTEM_NAV_ITEMS.length, 16);
  const labels = ECOSYSTEM_NAV_ITEMS.map((i) => i.label);
  assert.deepEqual(labels, [
    'Home',
    'Omnaris',
    'AI Tutoring',
    'Study Rooms',
    'Skills Arena',
    'NEXUS',
    'Universal Lab',
    'Learn',
    'Connect',
    'Discover',
    'Missions',
    'Create',
    'Launchpad',
    'Marketplace',
    'Profile',
    'Portfolio',
  ]);
  assert.equal(ECOSYSTEM_NAV_ITEMS.some((i) => i.id === 'voice-studio'), false);
  assert.equal(ECOSYSTEM_NAV_ITEMS[ECOSYSTEM_NAV_ITEMS.length - 1].id, 'portfolio');
  assert.equal(normalizeWorkspaceSection('dashboard'), 'home');
  assert.equal(normalizeWorkspaceSection('ai-engine'), 'ai');
  assert.equal(normalizeWorkspaceSection('voice-studio'), 'ai');
  assert.equal(normalizeWorkspaceSection('communities'), 'connections');
  assert.equal(normalizeWorkspaceSection('opportunities'), 'discover');
  assert.equal(normalizeWorkspaceSection('business'), 'create');
  assert.equal(normalizeWorkspaceSection('services'), 'marketplace');
});

test('toggleHomeWidget flips only the requested widget', () => {
  const before = DEFAULT_HOME_WIDGETS.find((w) => w.id === 'savedResources')?.enabled;
  const next = toggleHomeWidget(DEFAULT_HOME_WIDGETS, 'savedResources');
  const after = next.find((w) => w.id === 'savedResources')?.enabled;
  assert.equal(after, !before);
  assert.equal(
    next.find((w) => w.id === 'aiShortcut')?.enabled,
    DEFAULT_HOME_WIDGETS.find((w) => w.id === 'aiShortcut')?.enabled
  );
});

test('computeStartupCompletionPct calculates 8-step progress accurately', () => {
  assert.equal(STARTUP_STEPS.length, 8);
  assert.equal(computeStartupCompletionPct({}), 0);

  const partial = computeStartupCompletionPct({
    idea: {
      notes: 'Students struggle to find affordable verified lab kits for home robotics.',
      completedChecks: [...STARTUP_STEPS[0].checklist],
    },
  });
  assert.equal(partial, 13); // 1 of 8 = 12.5% -> 13%

  const full: Record<string, { notes: string; completedChecks: string[] }> = {};
  for (const s of STARTUP_STEPS) {
    full[s.key] = {
      notes: 'Detailed validated notes for this startup milestone step.',
      completedChecks: [...s.checklist],
    };
  }
  assert.equal(computeStartupCompletionPct(full), 100);
});

test('computeStudyProgress computes remaining and completion percentage', () => {
  assert.deepEqual(computeStudyProgress([]), {
    total: 0,
    completed: 0,
    remaining: 0,
    percent: 0,
  });

  const stats = computeStudyProgress([
    { id: '1', title: 'Calc Ch 4', subject: 'Math', dueDate: '2026-12-10', priority: 'high', completed: true },
    { id: '2', title: 'Optics Lab', subject: 'Physics', dueDate: '2026-12-12', priority: 'medium', completed: false },
    { id: '3', title: 'Essay Draft', subject: 'English', dueDate: '2026-12-14', priority: 'low', completed: true },
  ]);
  assert.deepEqual(stats, { total: 3, completed: 2, remaining: 1, percent: 67 });
});

test('adaptPromptForEducationLevel adapts instructions by student level', () => {
  assert.equal(adaptPromptForEducationLevel('   ', 'beginner'), '');
  assert.match(adaptPromptForEducationLevel('What is mitosis?', 'beginner'), /Beginner/);
  assert.match(adaptPromptForEducationLevel('What is mitosis?', 'intermediate'), /Intermediate/);
  assert.match(adaptPromptForEducationLevel('What is mitosis?', 'advanced'), /Advanced/);
});

test('sanitizePublicSearchUsers strips email, phone, and guardianEmail', () => {
  const safe = sanitizePublicSearchUsers([
    {
      uid: 'u1',
      fullName: 'Aarav Patel',
      username: 'aarav',
      country: 'India',
      learningLevel: 'intermediate',
      interests: ['AI', 'Robotics'],
      email: 'private@example.com',
      phoneNumber: '+911234567890',
      guardianEmail: 'parent@example.com',
    },
  ]);
  assert.equal(safe.length, 1);
  assert.equal('email' in safe[0], false);
  assert.equal('phoneNumber' in safe[0], false);
  assert.equal('guardianEmail' in safe[0], false);
  assert.equal(safe[0].fullName, 'Aarav Patel');
});
