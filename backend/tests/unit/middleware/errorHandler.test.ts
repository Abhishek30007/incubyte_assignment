import type { Request, Response } from 'express';
import { errorHandler } from '../../../src/middleware/errorHandler';

describe('errorHandler middleware', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns 500 INTERNAL_ERROR with a generic message for an unknown error', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = {} as Response;
    const json = jest.fn();
    const status = jest.fn(() => res);
    Object.assign(res, { status, json });
    const next = jest.fn();

    errorHandler(new Error('boom'), {} as Request, res, next);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    expect(JSON.stringify(json.mock.calls[0])).not.toContain('boom');
    expect(next).not.toHaveBeenCalled();
  });
});
