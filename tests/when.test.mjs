// @map Tests for the date and time helpers (lib/when.ts): Swedish time on the summer time days, red days,
// and the free start for a planned abonnemang visit. Run: npm test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { firstSlot, isHoliday, pickFreeStart, toIso, usualStart, workingDay } from "../lib/when.ts";

test("toIso: 09:00 Swedish time on both summer time change days", () => {
  assert.equal(toIso("2026-03-29", 9, 0), "2026-03-29T07:00:00.000Z"); // summer time has started
  assert.equal(toIso("2026-10-25", 9, 0), "2026-10-25T08:00:00.000Z"); // back to winter time
  // 01:30, just before each change: still the old time (winter in March, summer in October).
  assert.equal(toIso("2026-03-29", 1, 30), "2026-03-29T00:30:00.000Z");
  assert.equal(toIso("2026-10-25", 1, 30), "2026-10-24T23:30:00.000Z");
});

test("isHoliday and workingDay: red days move to the next working day", () => {
  assert.ok(isHoliday("2026-04-06")); // annandag påsk
  assert.ok(isHoliday("2026-04-03")); // långfredag
  assert.ok(isHoliday("2026-05-14")); // Kristi himmelsfärd
  assert.ok(isHoliday("2026-06-19")); // midsommarafton
  assert.ok(!isHoliday("2026-04-07"));
  assert.equal(workingDay("2026-04-07"), "2026-04-07"); // a normal day stays
  assert.equal(workingDay("2026-04-03"), "2026-04-07"); // långfredag, the weekend, annandag påsk
  // The red days on a weekend: a Saturday plan must not step onto them either.
  assert.ok(isHoliday("2026-04-05")); // påskdagen
  assert.ok(isHoliday("2026-05-24")); // pingstdagen
  assert.ok(isHoliday("2026-06-20")); // midsommardagen
  assert.ok(isHoliday("2026-10-31")); // alla helgons dag
  assert.ok(!isHoliday("2026-06-27")); // the Saturday after midsommar is a normal day
  assert.equal(workingDay("2026-06-20"), "2026-06-22"); // midsommardagen, Sunday -> Monday
});

test("usualStart: a visit moved by a red day or a clash does not move the visits after it", () => {
  // Thursdays 09:00, the newest moved to Friday by Kristi himmelsfärd and to 09:30 by a clash.
  const starts = [toIso("2027-05-07", 9, 30), toIso("2027-03-25", 9, 0), toIso("2027-02-11", 9, 0), toIso("2026-12-31", 9, 0)];
  assert.deepEqual(usualStart(starts), { day: "2027-05-06", hour: 9, minute: 0 });
  // Moved for good by staff (two Mondays in a row win the tie over the older Thursdays): Monday it is.
  const moved = [toIso("2027-05-10", 10, 0), toIso("2027-04-05", 10, 0), toIso("2027-02-25", 9, 0), toIso("2027-01-14", 9, 0)];
  assert.deepEqual(usualStart(moved), { day: "2027-05-10", hour: 10, minute: 0 });
  // Moved by hand to the Wednesday before: counted from the nearest Thursday, the day after it. A weekly plan
  // books Thursday 3 Dec (not Thursday 26 Nov, the day after the Wednesday visit).
  const byHand = [toIso("2026-11-25", 9, 0), toIso("2026-11-19", 9, 0), toIso("2026-11-12", 9, 0), toIso("2026-11-05", 9, 0)];
  assert.equal(usualStart(byHand).day, "2026-11-26");
  // Moved by hand from Thursday to Tuesday: back to Thursday, not a Tuesday customer for good.
  const toTuesday = [toIso("2027-03-09", 9, 0), toIso("2027-01-28", 9, 0), toIso("2026-12-17", 9, 0), toIso("2026-11-05", 9, 0)];
  assert.equal(usualStart(toTuesday).day, "2027-03-11");
  // Julafton (Thursday 24 Dec) moved to Monday 28 Dec: counted from the 24th.
  const christmas = [toIso("2026-12-28", 9, 0), toIso("2026-12-17", 9, 0), toIso("2026-12-10", 9, 0)];
  assert.equal(usualStart(christmas).day, "2026-12-24");
  // Weekly after Christmas: two Mondays pushed by red days (28 Dec, 4 Jan) do not outvote the Thursdays.
  const newYear = [toIso("2027-01-04", 9, 0), toIso("2026-12-28", 9, 0), toIso("2026-12-17", 9, 0), toIso("2026-12-10", 9, 0)];
  assert.equal(usualStart(newYear).day, "2026-12-31");
});

test("firstSlot: the first suggestion in Ny bokning is never a Sunday or a red day", () => {
  assert.equal(firstSlot("2026-10-20").day, "2026-10-21"); // tomorrow
  assert.equal(firstSlot("2026-10-24").day, "2026-10-26"); // Saturday -> past the Sunday
  assert.equal(firstSlot("2026-12-23").day, "2026-12-28"); // past julafton, juldagen, annandag jul and Sunday
  assert.equal(firstSlot("2026-12-30").day, "2027-01-02"); // past nyårsafton and nyårsdagen
});

test("pickFreeStart: the wanted time, else 30 minutes later, 30 earlier ..., never closer than 30 minutes", () => {
  const MIN = 60 * 1000;
  const nine = Date.parse(toIso("2026-11-02", 9, 0));
  assert.equal(pickFreeStart(nine, [], 30 * MIN), nine);
  // A job at 09:10: 09:30 is only 20 minutes from it, so 08:30 (30 earlier) is the nearest free time.
  assert.equal(pickFreeStart(nine, [nine + 10 * MIN], 30 * MIN), nine - 30 * MIN);
  // Exactly 30 minutes apart is allowed.
  assert.equal(pickFreeStart(nine, [nine + 30 * MIN], 30 * MIN), nine);
  // Every half hour from 05:00 to 13:00 taken: nothing free within 4 hours.
  const taken = Array.from({ length: 17 }, (_, i) => nine + (i - 8) * 30 * MIN);
  assert.equal(pickFreeStart(nine, taken, 30 * MIN), null);
});
