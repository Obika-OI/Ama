import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseToMinutes,
  minutesToAmPm,
  minutesTo24h,
  calculateIntervalTimes,
  getDailyTimesForReminder,
  evaluatePRNSafety,
  getDueRemindersNow,
} from '../src/utils/scheduleEngine';
import type { Reminder } from '../src/types';

test('parseToMinutes and formatters handle 12h/24h boundaries accurately', () => {
  assert.equal(parseToMinutes('12:00 AM'), 0);
  assert.equal(parseToMinutes('08:30 AM'), 510);
  assert.equal(parseToMinutes('12:00 PM'), 720);
  assert.equal(parseToMinutes('09:15 PM'), 1275);
  assert.equal(parseToMinutes('14:45'), 885);

  assert.equal(minutesToAmPm(0), '12:00 AM');
  assert.equal(minutesToAmPm(720), '12:00 PM');
  assert.equal(minutesToAmPm(1275), '09:15 PM');
  assert.equal(minutesTo24h(1275), '21:15');
});

test('calculateIntervalTimes supports continuous 24h and waking-hours modes', () => {
  const continuous = calculateIntervalTimes('06:00 AM', 6, 'continuous_24h');
  assert.deepEqual(continuous, ['12:00 AM', '06:00 AM', '12:00 PM', '06:00 PM']);

  const waking = calculateIntervalTimes('08:00 AM', 4, 'waking_hours', '07:00 AM', '09:00 PM');
  assert.deepEqual(waking, ['08:00 AM', '12:00 PM', '04:00 PM', '08:00 PM']);
});

test('evaluatePRNSafety enforces minimum interval and rolling 24h dose limit', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');

  // Too soon after previous dose (2h ago with 4h minimum)
  const minIntervalCheck = evaluatePRNSafety(
    {
      dosage: '2.5ml',
      minIntervalHours: 4,
      maxDosesPer24h: 4,
      doseLogs: [{ id: 'd1', dosage: '2.5ml', timestamp: '2026-06-15T10:00:00.000Z' }],
    },
    now
  );
  assert.equal(minIntervalCheck.isSafe, false);
  assert.equal(minIntervalCheck.lockReason, 'min_interval');
  assert.equal(minIntervalCheck.dosesInLast24h, 1);

  // At 24h max doses even though last dose was 5h ago
  const maxDosesCheck = evaluatePRNSafety(
    {
      dosage: '2.5ml',
      minIntervalHours: 4,
      maxDosesPer24h: 3,
      doseLogs: [
        { id: 'd1', dosage: '2.5ml', timestamp: '2026-06-14T15:00:00.000Z' },
        { id: 'd2', dosage: '2.5ml', timestamp: '2026-06-14T22:00:00.000Z' },
        { id: 'd3', dosage: '2.5ml', timestamp: '2026-06-15T07:00:00.000Z' },
      ],
    },
    now
  );
  assert.equal(maxDosesCheck.isSafe, false);
  assert.equal(maxDosesCheck.lockReason, 'max_doses');
  assert.equal(maxDosesCheck.dosesInLast24h, 3);

  // Safe when past interval and under max doses
  const safeCheck = evaluatePRNSafety(
    {
      dosage: '2.5ml',
      minIntervalHours: 4,
      maxDosesPer24h: 4,
      doseLogs: [{ id: 'd1', dosage: '2.5ml', timestamp: '2026-06-15T06:00:00.000Z' }],
    },
    now
  );
  assert.equal(safeCheck.isSafe, true);
});

test('getDueRemindersNow returns matching active scheduled reminders and skips inactive/PRN', () => {
  const now = new Date(2026, 5, 15, 8, 30, 0); // Monday 08:30 local
  const reminders: Reminder[] = [
    {
      id: 'r-fixed',
      title: 'Vitamin D Drops',
      time: '08:30 AM',
      type: 'med',
      active: true,
      scheduleType: 'specific_times',
      specificTimesConfig: { times: ['08:30 AM', '08:30 PM'] },
    },
    {
      id: 'r-inactive',
      title: 'Paused Reminder',
      time: '08:30 AM',
      type: 'feed',
      active: false,
      scheduleType: 'specific_times',
    },
    {
      id: 'r-prn',
      title: 'Fever Syrup',
      time: '08:30 AM',
      type: 'med',
      active: true,
      scheduleType: 'prn',
    },
  ];

  assert.deepEqual(getDailyTimesForReminder(reminders[2], now), []);
  const due = getDueRemindersNow(reminders, now);
  assert.equal(due.length, 1);
  assert.equal(due[0].reminder.id, 'r-fixed');
});
