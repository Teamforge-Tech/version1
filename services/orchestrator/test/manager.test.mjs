import test from 'node:test';
import assert from 'node:assert/strict';
import { ManagerAgent } from '../src/manager.ts';

test('FR-9: Manager Agent Clarification Handling', () => {
  const clarificationOutput = {
    needsClarification: true,
    clarifyingQuestions: [
      'Should authentication support OAuth providers or email magic links?',
      'What should the export format be (CSV, JSON, or PDF)?',
    ],
  };

  const validated = ManagerAgent.validatePlan(clarificationOutput);
  assert.equal(validated.needsClarification, true);
  assert.equal(validated.clarifyingQuestions?.length, 2);
  assert.match(validated.clarifyingQuestions[0], /OAuth providers/);
});

test('FR-8 & FR-10: Manager Specification and Task DAG Validation', () => {
  const validPlan = {
    needsClarification: false,
    specification: {
      summary: 'Task management dashboard with real-time updates',
      targetAudience: 'Remote engineering teams',
      features: ['Kanban board', 'Task CRUD', 'Activity log'],
      technologyChoices: {
        frontend: 'React + Vite',
        backend: 'Node.js / Express',
      },
      acceptanceCriteria: [
        {
          id: 'AC-1',
          description: 'Users can create a new task card with title and priority',
          testableScenario: 'Given an empty board, When submitting new card, Then card appears in column',
        },
      ],
    },
    tasks: [
      {
        id: 'TASK-1',
        title: 'Project Scaffolding',
        description: 'Initialize Vite React frontend and Express server',
        role: 'DEVELOPER',
        taskType: 'SETUP',
        difficulty: 1, // Valid (1)
        dependencies: [],
        acceptanceCriteriaIds: ['AC-1'],
      },
      {
        id: 'TASK-2',
        title: 'Implement Task Card Component',
        description: 'Create Kanban column and task card UI',
        role: 'DEVELOPER',
        taskType: 'UI_COMPONENT',
        difficulty: 2, // Valid (2)
        dependencies: ['TASK-1'],
        acceptanceCriteriaIds: ['AC-1'],
      },
    ],
  };

  const validated = ManagerAgent.validatePlan(validPlan);
  assert.equal(validated.needsClarification, false);
  assert.equal(validated.tasks?.length, 2);
  assert.equal(validated.tasks[1].dependencies[0], 'TASK-1');
  assert.equal(validated.specification?.technologyChoices.frontend, 'React + Vite');
});

test('FR-10: Rejects Invalid Task Difficulties and Circular Dependencies', () => {
  const invalidDifficulty = {
    needsClarification: false,
    specification: {
      summary: 'Test',
      features: ['F1'],
      acceptanceCriteria: [{ id: 'AC-1', description: 'Test', testableScenario: 'Test' }],
    },
    tasks: [
      {
        id: 'TASK-1',
        title: 'Bad Difficulty',
        role: 'DEVELOPER',
        taskType: 'SETUP',
        difficulty: 5, // Invalid! Must be 1, 2, or 3
        dependencies: [],
        acceptanceCriteriaIds: ['AC-1'],
      },
    ],
  };

  assert.throws(() => {
    ManagerAgent.validatePlan(invalidDifficulty);
  }, /has invalid difficulty 5/);

  const circularDep = {
    needsClarification: false,
    specification: {
      summary: 'Test',
      features: ['F1'],
      acceptanceCriteria: [{ id: 'AC-1', description: 'Test', testableScenario: 'Test' }],
    },
    tasks: [
      {
        id: 'TASK-1',
        title: 'Self Loop',
        role: 'DEVELOPER',
        taskType: 'SETUP',
        difficulty: 1,
        dependencies: ['TASK-1'], // Self dependency!
        acceptanceCriteriaIds: ['AC-1'],
      },
    ],
  };

  assert.throws(() => {
    ManagerAgent.validatePlan(circularDep);
  }, /Circular dependency detected/);
});
