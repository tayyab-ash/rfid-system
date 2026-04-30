// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      ecmaVersion: 6,
      sourceType: 'module',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-explicit-any': 'error',

      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],

      'no-console': 'error',

      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.name='process'][property.name='env']",
          message: 'Use ENV instead of accessing process.env directly',
        },
        {
          selector:
            "CallExpression[callee.property.name='toString'][callee.object.type='CallExpression'][callee.object.callee.name='Decimal']",
          message:
            'Do not use .toString() on Decimal objects. Use .toFixed() or another appropriate method instead.',
        },
        {
          selector:
            "CallExpression[callee.property.name='toString'][callee.object.type='NewExpression'][callee.object.callee.name='Decimal']",
          message:
            'Do not use .toString() on Decimal objects. Use .toFixed() or another appropriate method instead.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          name: '@nestjs/config',
          message: 'Use ENV from app.config.ts instead',
        },
      ],
    },
  },
);
