export type ErrorCode =
  | 'MALFORMED_JSON'
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'EMAIL_TAKEN'
  | 'EVENT_NOT_FOUND'
  | 'BOOKING_NOT_FOUND'
  | 'DUPLICATE_EVENT_CODE'
  | 'EVENT_IN_PAST'
  | 'EVENT_STARTED'
  | 'INSUFFICIENT_SEATS'
  | 'EVENT_HAS_BOOKINGS'
  | 'BOOKING_ALREADY_CANCELLED'
  | 'SEAT_LIMIT_EXCEEDED'
  | 'NOT_FOUND'
  | 'PAYLOAD_TOO_LARGE'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

const insufficientSeatsMessage = (seatsAvailable: number): string =>
  seatsAvailable === 0
    ? 'No seats available'
    : `Only ${seatsAvailable} ${seatsAvailable === 1 ? 'seat' : 'seats'} available`;

export const errors = {
  validation: (details: unknown) =>
    new AppError('VALIDATION_ERROR', 422, 'Request validation failed', details),
  emailTaken: () => new AppError('EMAIL_TAKEN', 409, 'An account with this email already exists'),
  unauthenticated: () => new AppError('UNAUTHENTICATED', 401, 'Authentication required'),
  invalidCredentials: () => new AppError('INVALID_CREDENTIALS', 401, 'Invalid email or password'),
  notFound: () => new AppError('NOT_FOUND', 404, 'Route not found'),
  malformedJson: () => new AppError('MALFORMED_JSON', 400, 'Request body is not valid JSON'),
  eventNotFound: () => new AppError('EVENT_NOT_FOUND', 404, 'Event not found'),
  eventStarted: () => new AppError('EVENT_STARTED', 409, 'Event has already started'),
  eventHasBookings: () =>
    new AppError('EVENT_HAS_BOOKINGS', 409, 'Event has confirmed bookings and cannot be deleted'),
  insufficientSeats: (seatsAvailable: number) =>
    new AppError('INSUFFICIENT_SEATS', 409, insufficientSeatsMessage(seatsAvailable), {
      seatsAvailable,
    }),
  seatLimitExceeded: (limit: number) =>
    new AppError('SEAT_LIMIT_EXCEEDED', 422, `An event cannot have more than ${limit} seats`),
  eventInPast: () => new AppError('EVENT_IN_PAST', 422, 'Event must start in the future'),
  duplicateEventCode: (code: string) =>
    new AppError('DUPLICATE_EVENT_CODE', 409, `Event code ${code} is already in use`),
  payloadTooLarge: () => new AppError('PAYLOAD_TOO_LARGE', 413, 'Request body is too large'),
  internal: () => new AppError('INTERNAL_ERROR', 500, 'Something went wrong'),
  forbidden: () =>
    new AppError('FORBIDDEN', 403, 'You do not have permission to perform this action'),
  bookingNotFound: () => new AppError('BOOKING_NOT_FOUND', 404, 'Booking not found'),
  bookingAlreadyCancelled: () =>
    new AppError('BOOKING_ALREADY_CANCELLED', 409, 'Booking is already cancelled'),
};
