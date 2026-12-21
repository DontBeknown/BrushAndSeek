import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const boundaries = (patterns) => [
  'error',
  {
    patterns: patterns.map((pattern) => ({
      group: [pattern],
      message: 'Use an allowed workspace public entry point.',
    })),
  },
];

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      '**/dist/**',
      '**/.wrangler/**',
      'mockup/**',
      '**/worker-configuration.d.ts',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
      'no-restricted-imports': boundaries([
        '@brush-and-seek/*/*',
        '**/apps/**/src/**',
        '**/packages/**/src/**',
      ]),
    },
  },
  {
    files: ['apps/web/src/**/*.ts'],
    rules: {
      'no-restricted-imports': boundaries([
        '@brush-and-seek/match',
        '@brush-and-seek/worker',
        '@brush-and-seek/*/*',
        '**/worker/**',
        '**/packages/**',
      ]),
    },
  },
  {
    files: ['apps/worker/src/**/*.ts'],
    rules: {
      'no-restricted-imports': boundaries([
        '@brush-and-seek/web',
        '@brush-and-seek/geometry',
        '@brush-and-seek/*/*',
        '**/web/**',
        '**/packages/**',
      ]),
    },
  },
  {
    files: ['packages/match/src/**/*.ts'],
    rules: {
      'no-restricted-imports': boundaries([
        '@brush-and-seek/protocol',
        '@brush-and-seek/web',
        '@brush-and-seek/worker',
        '@brush-and-seek/*/*',
        '**/apps/**',
        '**/protocol/**',
      ]),
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'fetch',
        'WebSocket',
      ],
    },
  },
  {
    files: ['packages/geometry/src/**/*.ts'],
    rules: {
      'no-restricted-imports': boundaries([
        '@brush-and-seek/*',
        '**/apps/**',
        '**/match/**',
        '**/protocol/**',
      ]),
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'fetch',
        'WebSocket',
      ],
    },
  },
  {
    files: ['packages/protocol/src/**/*.ts'],
    rules: {
      'no-restricted-imports': boundaries([
        '@brush-and-seek/*',
        '**/apps/**',
        '**/match/**',
      ]),
    },
  },
);
