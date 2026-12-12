import { loadConfig } from '../../../src/config/env';

const validEnv = {
  DATABASE_URL: 'postgres://tickets:tickets@localhost:5432/tickets_dev',
  JWT_SECRET: 'a'.repeat(32),
  CORS_ORIGIN: 'http://localhost:5173',
};

describe('loadConfig', () => {
  it('parses a valid environment and applies defaults', () => {
    expect(loadConfig(validEnv)).toEqual({
      port: 4000,
      databaseUrl: validEnv.DATABASE_URL,
      jwtSecret: validEnv.JWT_SECRET,
      jwtExpiresIn: '24h',
      bcryptCost: 10,
      corsOrigin: validEnv.CORS_ORIGIN,
    });
  });

  it('reads explicit PORT, JWT_EXPIRES_IN and BCRYPT_COST', () => {
    const config = loadConfig({
      ...validEnv,
      PORT: '5000',
      JWT_EXPIRES_IN: '1h',
      BCRYPT_COST: '12',
    });

    expect(config).toMatchObject({ port: 5000, jwtExpiresIn: '1h', bcryptCost: 12 });
  });

  it('refuses to start without JWT_SECRET', () => {
    const { JWT_SECRET: _omitted, ...env } = validEnv;

    expect(() => loadConfig(env)).toThrow(/JWT_SECRET/);
  });

  it('refuses a JWT_SECRET shorter than 32 characters', () => {
    expect(() => loadConfig({ ...validEnv, JWT_SECRET: 'a'.repeat(31) })).toThrow(/JWT_SECRET/);
  });

  it('refuses to start without DATABASE_URL', () => {
    const { DATABASE_URL: _omitted, ...env } = validEnv;

    expect(() => loadConfig(env)).toThrow(/DATABASE_URL/);
  });

  it('refuses to start without CORS_ORIGIN', () => {
    const { CORS_ORIGIN: _omitted, ...env } = validEnv;

    expect(() => loadConfig(env)).toThrow(/CORS_ORIGIN/);
  });
});
