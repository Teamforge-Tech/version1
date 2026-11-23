import type { PlannedTask, StructuredSpecification } from './types.ts';

export interface BenchmarkCase {
  id: string;
  name: string;
  difficulty: 1 | 2 | 3;
  task: PlannedTask;
  spec: StructuredSpecification;
  expectedFiles: string[];
}

/**
 * FR-36: Built-in Benchmark Suite
 * Preset evaluation tasks used to seed performance statistics across models.
 */
export const SEED_BENCHMARKS: BenchmarkCase[] = [
  {
    id: 'BM-DIFF-1-SETUP',
    name: 'Scaffold Package.json and Basic HTML',
    difficulty: 1,
    task: {
      id: 'BM-TASK-1',
      title: 'Initialize Project Files',
      description: 'Create package.json and index.html boilerplate',
      role: 'DEVELOPER',
      taskType: 'SETUP',
      difficulty: 1,
      dependencies: [],
      acceptanceCriteriaIds: ['BM-AC-1'],
    },
    spec: {
      summary: 'Basic Web Boilerplate',
      targetAudience: 'Developers',
      features: ['Package setup', 'HTML index'],
      technologyChoices: { frontend: 'HTML/JS', backend: 'None' },
      acceptanceCriteria: [
        {
          id: 'BM-AC-1',
          description: 'Valid package.json exists with name and version',
          testableScenario: 'Given root, When reading package.json, Then it parses as JSON',
        },
      ],
    },
    expectedFiles: ['package.json', 'index.html'],
  },
  {
    id: 'BM-DIFF-2-CRUD',
    name: 'In-Memory Todo Store API',
    difficulty: 2,
    task: {
      id: 'BM-TASK-2',
      title: 'Implement CRUD Todo Manager',
      description: 'Create an in-memory TodoStore class with add, list, and complete methods',
      role: 'DEVELOPER',
      taskType: 'FEATURE_LOGIC',
      difficulty: 2,
      dependencies: [],
      acceptanceCriteriaIds: ['BM-AC-2'],
    },
    spec: {
      summary: 'Todo Manager Service',
      targetAudience: 'Users',
      features: ['Add todo', 'Complete todo', 'Filter active todos'],
      technologyChoices: { frontend: 'None', backend: 'Node.js' },
      acceptanceCriteria: [
        {
          id: 'BM-AC-2',
          description: 'Adding a todo creates an item with id and completed=false',
          testableScenario: 'When add("Buy milk"), Then items array contains title and id',
        },
      ],
    },
    expectedFiles: ['src/todoStore.mjs'],
  },
  {
    id: 'BM-DIFF-3-ALGO',
    name: 'Directed Graph Cycle Detection Algorithm',
    difficulty: 3,
    task: {
      id: 'BM-TASK-3',
      title: 'Build Topological Sorter and Cycle Detector',
      description: 'Implement Kahn algorithm or DFS cycle detector for complex task DAGs',
      role: 'DEVELOPER',
      taskType: 'ALGORITHM',
      difficulty: 3,
      dependencies: [],
      acceptanceCriteriaIds: ['BM-AC-3'],
    },
    spec: {
      summary: 'DAG Dependency Analyzer',
      targetAudience: 'Engineers',
      features: ['Cycle detection', 'Topological task ordering'],
      technologyChoices: { frontend: 'None', backend: 'TypeScript/Node' },
      acceptanceCriteria: [
        {
          id: 'BM-AC-3',
          description: 'Detects circular loop: A->B->C->A returns hasCycle=true',
          testableScenario: 'Given cyclical graph, When detectCycle() called, Then returns true',
        },
      ],
    },
    expectedFiles: ['src/graph.mjs'],
  },
];
