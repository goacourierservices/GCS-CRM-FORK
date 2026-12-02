import type { TicketPriority } from './constants.js';

export interface BusinessHoursConfig {
  timezone: string; // e.g. 'Asia/Kolkata'
  startTime: string; // '09:30'
  endTime: string; // '18:00'
  workingDays: number[]; // 0=Sun .. 6=Sat; default [1,2,3,4,5,6]
  holidayDates: string[]; // 'YYYY-MM-DD' in Asia/Kolkata
}

export interface SlaPolicyTarget {
  priority: TicketPriority;
  firstResponseMinutes: number;
  investigationReviewMinutes: number;
}

export const DEFAULT_BUSINESS_HOURS: BusinessHoursConfig = {
  timezone: 'Asia/Kolkata',
  startTime: '09:30',
  endTime: '18:00',
  workingDays: [1, 2, 3, 4, 5, 6],
  holidayDates: [],
};

// 1 working day = 8.5 working hours = 510 minutes (9:30 AM to 6:00 PM)
export const WORKING_DAY_MINUTES = 510;

export const DEFAULT_SLA_POLICIES: Record<TicketPriority, SlaPolicyTarget> = {
  URGENT: { priority: 'URGENT', firstResponseMinutes: 60, investigationReviewMinutes: 240 },
  HIGH: { priority: 'HIGH', firstResponseMinutes: 120, investigationReviewMinutes: WORKING_DAY_MINUTES },
  NORMAL: { priority: 'NORMAL', firstResponseMinutes: 240, investigationReviewMinutes: WORKING_DAY_MINUTES * 2 },
  LOW: { priority: 'LOW', firstResponseMinutes: WORKING_DAY_MINUTES, investigationReviewMinutes: WORKING_DAY_MINUTES * 3 },
};

function parseTimeMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Converts a UTC Date into local wall-clock parts in the target IANA timezone (default Asia/Kolkata).
 */
export function getZonedParts(date: Date, timezone = 'Asia/Kolkata'): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0=Sun..6=Sat
  dateString: string;
} {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const dateString = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: weekdayMap[map.weekday] ?? 0,
    dateString,
  };
}

export function isWorkingDay(date: Date, config: BusinessHoursConfig): boolean {
  const parts = getZonedParts(date, config.timezone);
  if (!config.workingDays.includes(parts.weekday)) return false;
  if (config.holidayDates.includes(parts.dateString)) return false;
  return true;
}

/**
 * Adds `workingMinutes` to `startDate` respecting GCS business hours and holidays.
 * Iterates minute-by-minute/day-by-day cleanly without timezone drift.
 */
export function addWorkingMinutes(
  startDate: Date,
  workingMinutes: number,
  config: BusinessHoursConfig = DEFAULT_BUSINESS_HOURS
): Date {
  if (workingMinutes <= 0) return new Date(startDate.getTime());

  const startMinOfDay = parseTimeMinutes(config.startTime);
  const endMinOfDay = parseTimeMinutes(config.endTime);
  if (endMinOfDay <= startMinOfDay) {
    return new Date(startDate.getTime() + workingMinutes * 60_000);
  }

  let cursor = new Date(startDate.getTime());
  // Align to whole minute boundary if needed while preserving sub-minute offset at end
  let remaining = workingMinutes;
  let guard = 0;

  while (remaining > 0 && guard < 365 * 4) {
    guard++;
    const parts = getZonedParts(cursor, config.timezone);
    const working =
      config.workingDays.includes(parts.weekday) && !config.holidayDates.includes(parts.dateString);
    const minOfDay = parts.hour * 60 + parts.minute;

    if (!working || minOfDay >= endMinOfDay) {
      // Jump close to next day's start
      const minutesToMidnight = 24 * 60 - minOfDay;
      cursor = new Date(cursor.getTime() + (minutesToMidnight + startMinOfDay) * 60_000);
      continue;
    }

    if (minOfDay < startMinOfDay) {
      cursor = new Date(cursor.getTime() + (startMinOfDay - minOfDay) * 60_000);
      continue;
    }

    const availableToday = endMinOfDay - minOfDay;
    if (remaining <= availableToday) {
      cursor = new Date(cursor.getTime() + remaining * 60_000);
      remaining = 0;
    } else {
      remaining -= availableToday;
      const minutesToNextStart = 24 * 60 - minOfDay + startMinOfDay;
      cursor = new Date(cursor.getTime() + minutesToNextStart * 60_000);
    }
  }

  return cursor;
}

export function formatInIST(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}
