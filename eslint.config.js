import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['graphify-out/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node }
    }
  },
  {
    files: ['backend/src/**/*.ts', 'tests/**/*.ts'],
    extends: [tseslint.configs.recommended],
    languageOptions: {
      globals: { ...globals.node }
    },
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      // Obliga a `import type` para lo que solo es tipo: Node lo borra al ejecutar.
      '@typescript-eslint/consistent-type-imports': 'error'
    }
  },
  {
    // Scripts clásicos de navegador: cada página carga los suyos con <script src>.
    files: ['frontend/ts/**/*.ts'],
    extends: [tseslint.configs.recommended],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser }
    },
    rules: {
      // Las funciones que se llaman desde onclick se declaran con /* exported ... */.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }]
    }
  },
  {
    files: ['frontend/ts/types/*.d.ts'],
    rules: { '@typescript-eslint/no-unused-vars': 'off' }
  }
);
