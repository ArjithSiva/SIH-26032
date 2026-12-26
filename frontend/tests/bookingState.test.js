import { describe, expect, it } from 'vitest';
import { isLateArrival } from '../src/utils/bookingState.js';

// 09:30 in India on 24 December 2026.
const now = new Date('2026-12-24T04:00:00Z');
const booking = { date: '2026-12-24', endTime: '09:00', queueStatus: 'waiting', procurementStage: 'booked' };

describe('isLateArrival', () => {
  it('is late once the slot has ended today', () => expect(isLateArrival(booking, now)).toBe(true));
  it('is not late during the slot', () => expect(isLateArrival({ ...booking, endTime: '10:00' }, now)).toBe(false));
  it('keeps the mark after check-in', () => expect(isLateArrival({ ...booking, lateArrival: true, procurementStage: 'checked_in' }, now)).toBe(true));
  it('ignores missed and future bookings', () => {
    expect(isLateArrival({ ...booking, queueStatus: 'absent' }, now)).toBe(false);
    expect(isLateArrival({ ...booking, date: '2026-12-25' }, now)).toBe(false);
  });
});
