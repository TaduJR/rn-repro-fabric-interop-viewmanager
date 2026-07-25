import type { Linter } from 'eslint';

const reactNativeConfig = require('@react-native/eslint-config/flat');

const config: Linter.Config[] = [
  ...reactNativeConfig,
  {
    ignores: ['android/**', 'ios/**', 'vendor/**'],
  },
];

module.exports = config;
