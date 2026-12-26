import { expect, it } from 'vitest';
import { formatDueDate } from './format-due.ts';

it('formats a due date in the given language', () => {
  expect(formatDueDate('2026-10-25', 'en')).toBe('Oct 25, 2026');
  expect(formatDueDate('2026-10-25', 'es')).toBe('25 oct 2026');
});

it.each(['America/Los_Angeles', 'Pacific/Kiritimati'])('keeps the calendar day in %s', (zone) => {
  const previous = process.env.TZ;
  process.env.TZ = zone;
  try {
    expect(formatDueDate('2026-01-01', 'en')).toBe('Jan 1, 2026');
    expect(formatDueDate('2026-01-01T23:30:00Z', 'en')).toBe('Jan 1, 2026');
  } finally {
    if (previous === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previous;
    }
  }
});

it('shows a value that is not a date as it is', () => {
  expect(formatDueDate('soon', 'en')).toBe('soon');
  expect(formatDueDate('2026-13-45', 'en')).toBe('2026-13-45');
});
