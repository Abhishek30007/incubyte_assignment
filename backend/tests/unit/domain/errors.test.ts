import { errors } from '../../../src/domain/errors';

describe('errors.insufficientSeats', () => {
  it.each([
    [0, 'No seats available'],
    [1, 'Only 1 seat available'],
    [3, 'Only 3 seats available'],
  ])('with %i seats left says "%s"', (seatsAvailable, message) => {
    const error = errors.insufficientSeats(seatsAvailable);

    expect(error.message).toBe(message);
    expect(error.details).toEqual({ seatsAvailable });
  });
});
