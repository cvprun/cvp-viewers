import {describe, expect, it} from 'vitest';

import {formatClock, formatDate} from '@/lib/datetime';

const MS = Date.UTC(2026, 0, 2, 3, 4, 5, 67);

describe('formatDate', () => {
  it('writes a sortable date in the given time zone', () => {
    expect(formatDate(MS, {timezone: 'UTC'})).toBe('2026-01-02');
    expect(formatDate(Date.UTC(2026, 0, 1, 20), {timezone: 'Asia/Seoul'})).toBe(
      '2026-01-02'
    );
  });

  it('gives nothing for a value that is not a time', () => {
    expect(formatDate(Number.NaN)).toBe('');
  });
});

describe('formatClock', () => {
  it('writes a 24-hour clock', () => {
    expect(formatClock(MS, {timezone: 'UTC'})).toBe('03:04:05');
    expect(formatClock(Date.UTC(2026, 0, 2, 0, 0, 0), {timezone: 'UTC'})).toBe(
      '00:00:00'
    );
  });

  it('adds milliseconds up to the asked digits', () => {
    expect(formatClock(MS, {timezone: 'UTC', fractionalDigits: 3})).toBe(
      '03:04:05.067'
    );
    expect(formatClock(MS, {timezone: 'UTC', fractionalDigits: 1})).toBe('03:04:05.0');
  });

  it('keeps milliseconds right before the epoch', () => {
    expect(formatClock(-1, {timezone: 'UTC', fractionalDigits: 3})).toBe(
      '23:59:59.999'
    );
  });

  it('gives nothing for a value that is not a time', () => {
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe('');
  });
});
