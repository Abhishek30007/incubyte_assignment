import { endOfLocalDay, formatEventDate, isStarted, startOfLocalDay } from '../time';

describe('formatEventDate (tests run in Asia/Kolkata)', () => {
  it('formats an ISO instant as a readable local date and time', () => {
    expect(formatEventDate('2027-01-10T14:30:00.000Z')).toBe('Sun, 10 Jan, 2027, 8:00 pm');
  });
});

describe('isStarted', () => {
  const startsAt = '2027-01-10T14:30:00.000Z';
  const instant = Date.parse(startsAt);

  it('is false before the start', () => {
    expect(isStarted(startsAt, instant - 1)).toBe(false);
  });

  it('is true exactly at the start and after it', () => {
    expect(isStarted(startsAt, instant)).toBe(true);
    expect(isStarted(startsAt, instant + 1)).toBe(true);
  });
});

describe('local day bounds for date filters', () => {
  it('turns a YYYY-MM-DD date into the ISO instant its local day starts', () => {
    expect(startOfLocalDay('2027-01-10')).toBe('2027-01-09T18:30:00.000Z');
  });

  it('turns a YYYY-MM-DD date into the ISO instant its local day ends', () => {
    expect(endOfLocalDay('2027-01-10')).toBe('2027-01-10T18:29:59.999Z');
  });
});
