import { formatLocalDateKey } from "./dateOnly.js";

export function getAppointmentCalendarCells(month: Date): Array<Date | null> {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  return Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day < 1 || day > daysInMonth ? null : new Date(year, monthIndex, day);
  });
}

export function isAppointmentDateSelectable(date: Date, today = new Date()): boolean {
  return formatLocalDateKey(date) >= formatLocalDateKey(today);
}
