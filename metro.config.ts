import type { MetroConfig } from '@react-native/metro-config';

const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 */
const config: MetroConfig = {};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
