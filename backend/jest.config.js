/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  globalSetup: '<rootDir>/tests/setup/globalSetup.ts',
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts', '!src/scripts/*Cli.ts'],
  coverageThreshold: {
    global: { lines: 90 },
  },
};
