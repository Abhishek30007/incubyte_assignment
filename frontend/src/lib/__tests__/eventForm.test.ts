import {
  EMPTY_EVENT_FORM,
  eventToFormValues,
  toCreatePayload,
  toUpdatePayload,
  validateEventForm,
  type EventFormValues,
} from '../eventForm';
import type { EventDto } from '../../types';

// Tests run in Asia/Kolkata (UTC+05:30).
const NOW = Date.parse('2027-01-01T06:30:00.000Z'); // 1 Jan 2027, 12:00 local

const valid: EventFormValues = {
  code: ' rock-2027 ',
  name: '  Rock Night ',
  venue: ' NSCI Dome, Mumbai ',
  category: 'concert',
  startsAt: '2027-01-10T20:00',
  price: '1500.50',
  seats: '200',
};

const errorsFor = (overrides: Partial<EventFormValues>, includeSeats = true) =>
  validateEventForm({ ...valid, ...overrides }, { now: NOW, includeSeats });

describe('event form (FE-7)', () => {
  it('starts empty', () => {
    expect(EMPTY_EVENT_FORM).toEqual({
      code: '',
      name: '',
      venue: '',
      category: '',
      startsAt: '',
      price: '',
      seats: '',
    });
  });

  it('accepts valid values', () => {
    expect(errorsFor({})).toEqual({});
  });

  it('requires every field', () => {
    expect(validateEventForm(EMPTY_EVENT_FORM, { now: NOW, includeSeats: true })).toEqual({
      code: 'Code is required',
      name: 'Name is required',
      venue: 'Venue is required',
      category: 'Choose a category',
      startsAt: 'Start date and time is required',
      price: 'Price is required',
      seats: 'Seats are required',
    });
  });

  it.each(['ab', 'AB CD', 'ROCK_1', 'A'.repeat(21)])('rejects the code "%s"', (code) => {
    expect(errorsFor({ code }).code).toBe('Code must be 3–20 letters, digits or hyphens');
  });

  it('limits name and venue to 150 characters', () => {
    expect(errorsFor({ name: 'n'.repeat(150), venue: 'v'.repeat(150) })).toEqual({});
    expect(errorsFor({ name: 'n'.repeat(151), venue: 'v'.repeat(151) })).toEqual({
      name: 'Name must be at most 150 characters',
      venue: 'Venue must be at most 150 characters',
    });
  });

  it('rejects an unknown category', () => {
    expect(errorsFor({ category: 'opera' }).category).toBe('Choose a category');
  });

  it.each([
    ['exactly now', '2027-01-01T12:00'],
    ['in the past', '2026-12-31T23:59'],
  ])('rejects a start %s', (_, startsAt) => {
    expect(errorsFor({ startsAt }).startsAt).toBe('Start must be in the future');
  });

  it('rejects a malformed start', () => {
    expect(errorsFor({ startsAt: '2027-13-45T99:99' }).startsAt).toBe(
      'Enter a valid date and time',
    );
  });

  it('accepts a start one minute from now', () => {
    expect(errorsFor({ startsAt: '2027-01-01T12:01' })).toEqual({});
  });

  it.each([
    ['abc', 'Enter a valid amount'],
    ['-5', 'Enter a valid amount'],
    ['1.234', 'Enter a valid amount'],
    ['100000.01', 'Price must be at most ₹1,00,000'],
  ])('rejects the price "%s"', (price, message) => {
    expect(errorsFor({ price }).price).toBe(message);
  });

  it('accepts a free event and the maximum price', () => {
    expect(errorsFor({ price: '0' })).toEqual({});
    expect(errorsFor({ price: '100000' })).toEqual({});
  });

  it.each([
    ['2.5', 'Enter a whole number'],
    ['-1', 'Enter a whole number'],
    ['100001', 'Seats must be at most 100,000'],
  ])('rejects %s seats', (seats, message) => {
    expect(errorsFor({ seats }).seats).toBe(message);
  });

  it('accepts 0 and 100,000 seats', () => {
    expect(errorsFor({ seats: '0' })).toEqual({});
    expect(errorsFor({ seats: '100000' })).toEqual({});
  });

  it('ignores seats when editing', () => {
    expect(errorsFor({ seats: '' }, false)).toEqual({});
  });

  it('builds the create payload: normalised text, ISO start and paise', () => {
    expect(toCreatePayload(valid)).toEqual({
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: '2027-01-10T14:30:00.000Z',
      pricePaise: 150050,
      seatsAvailable: 200,
    });
  });

  it('builds the update payload without seats', () => {
    expect(toUpdatePayload(valid)).toEqual({
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: '2027-01-10T14:30:00.000Z',
      pricePaise: 150050,
    });
  });

  it('fills the form from an event in local time and rupees', () => {
    const event: EventDto = {
      id: 'e-1',
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: '2027-01-10T14:30:00.000Z',
      pricePaise: 150000,
      seatsAvailable: 200,
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
    };

    expect(eventToFormValues(event)).toEqual({
      code: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: '2027-01-10T20:00',
      price: '1500',
      seats: '200',
    });
    expect(eventToFormValues({ ...event, pricePaise: 150050 }).price).toBe('1500.50');
  });
});
