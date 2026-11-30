import assert from "node:assert/strict";
import test from "node:test";
import { getAppointmentCalendarCells, isAppointmentDateSelectable } from "../src/lib/appointmentCalendar.js";

test("appointment calendar uses the actual weekday offset and month length", () => {
  const january = getAppointmentCalendarCells(new Date(2026, 0, 1));
  assert.equal(january.length, 42);
  assert.deepEqual(january.slice(0, 4), [null, null, null, null]);
  assert.equal(january[4]?.getDate(), 1);
  assert.equal(january[34]?.getDate(), 31);
  assert.deepEqual(january.slice(35), [null, null, null, null, null, null, null]);
});

test("appointment calendar includes leap day and marks only today and future as selectable", () => {
  const february = getAppointmentCalendarCells(new Date(2024, 1, 1));
  assert.equal(february[32]?.getDate(), 29);
  assert.equal(february[33], null);

  const today = new Date(2026, 10, 29, 16, 30);
  assert.equal(isAppointmentDateSelectable(new Date(2026, 10, 28), today), false);
  assert.equal(isAppointmentDateSelectable(new Date(2026, 10, 29), today), true);
  assert.equal(isAppointmentDateSelectable(new Date(2026, 10, 30), today), true);
});
