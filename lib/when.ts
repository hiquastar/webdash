// @map Date and time helpers for the date strip and the time wheel. Days are "2026-10-19" strings.

const SV = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const HOURS = Array.from({ length: 24 }, (_, i) => i); // 00 to 23
export const MINUTES = Array.from({ length: 60 }, (_, i) => i); // 00 to 59
export const pad = (n: number) => String(n).padStart(2, "0");

// "2026-10-19" plus 3 days. Done in UTC so summer time can never skip or repeat a day.
export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// 0 = Sunday ... 6 = Saturday
export function weekday(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// A booking time from the database, as Swedish day, hour and minute.
export function partsOf(iso: string) {
  const p = Object.fromEntries(SV.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

// Day + hour + minute in SWEDISH time -> one exact moment for the database.
// Not the device's time: a phone set to Vietnam time must still book 09:00 in Sweden.
// Trick: read the time as if it were UTC, see what Stockholm shows for that moment, and move by the difference
// (1 hour in winter, 2 in summer). The difference is read twice: the first guess can land on the other side of a
// clock change (01:00 to 01:59 on the two Sundays it changes), the second is read at the right moment.
export function toIso(day: string, hour: number, minute: number) {
  const [y, m, d] = day.split("-").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, hour, minute);
  const offsetAt = (ms: number) => {
    const p = partsOf(new Date(ms).toISOString());
    const [py, pm, pd] = p.day.split("-").map(Number);
    return Date.UTC(py, pm - 1, pd, p.hour, p.minute) - ms;
  };
  return new Date(asUtc - offsetAt(asUtc - offsetAt(asUtc))).toISOString();
}

// Easter Sunday, "2026-04-05" (the Gregorian rule), for the red days that move every year.
function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}

// Swedish red days, and the eves nobody works (midsommarafton, julafton, nyårsafton). No visit is planned on them.
export function isHoliday(day: string) {
  const md = day.slice(5);
  if (["01-01", "01-06", "05-01", "06-06", "12-24", "12-25", "12-26", "12-31"].includes(md)) return true;
  // Långfredag, påskdagen, annandag påsk, Kristi himmelsfärd and pingstdagen: 2 days before, the day itself,
  // 1 day after, 39 and 49 days after Easter. (Påsk and pingst are Sundays, but a Saturday plan can step onto them.)
  const e = easter(Number(day.slice(0, 4)));
  if ([-2, 0, 1, 39, 49].some((n) => addDays(e, n) === day)) return true;
  const wd = weekday(day);
  if (md >= "06-19" && md <= "06-25" && wd === 5) return true; // midsommarafton: the Friday 19-25 June
  if (md >= "06-20" && md <= "06-26" && wd === 6) return true; // midsommardagen: the Saturday 20-26 June
  return (md === "10-31" || (md >= "11-01" && md <= "11-06")) && wd === 6; // alla helgons dag: Saturday 31 Oct-6 Nov
}

// The day itself, or after a red day the next working day (past the weekend too).
export function workingDay(day: string) {
  let d = day;
  while (isHoliday(d) || (d !== day && (weekday(d) === 0 || weekday(d) === 6))) d = addDays(d, 1);
  return d;
}

// The free start nearest to the wanted one, the rule for planned visits: the time itself, then 30 minutes later,
// 30 earlier, 60 later ... at most 4 hours away, and only between 07:00 and 18:00 Swedish time. Free means no
// taken start (milliseconds) closer than gapMs. null: nothing free.
export function pickFreeStart(wantedMs: number, taken: number[], gapMs: number) {
  const free = (ms: number) => taken.every((t) => Math.abs(t - ms) >= gapMs);
  if (free(wantedMs)) return wantedMs;
  for (let i = 1; i <= 8; i++) {
    for (const sign of [1, -1]) {
      const ms = wantedMs + sign * i * gapMs;
      const { hour } = partsOf(new Date(ms).toISOString());
      if (hour >= 7 && hour < 18 && free(ms)) return ms;
    }
  }
  return null;
}

// A visit a red day pushed later: a red day 1 to 6 days before it moves to exactly this day
// (julafton, Thursday 24 Dec, to Monday 28 Dec).
const pushed = (day: string) =>
  [1, 2, 3, 4, 5, 6].some((n) => {
    const d = addDays(day, -n);
    return isHoliday(d) && workingDay(d) === day;
  });

// Where the next abonnemang visits are counted from: the latest visit, but on the customer's usual weekday and
// time. So a visit moved by a red day (Thursday to Friday), by hand (Flytta) or away from a clash (09:00 to
// 09:30) does not move every visit after it.
// - The usual weekday: the most common among the latest visits that no red day pushed (else two Mondays after
//   Christmas would make a Thursday customer a Monday customer). The usual time: the most common. A tie goes
//   to the newest.
// - The day: the usual weekday nearest the latest visit (at most 3 days back or forward), or the red day that
//   pushed it. A Thursday visit moved to Tuesday counts from Thursday again, not from Tuesday for good.
// starts: the latest visits from the database, newest first (at least one).
export function usualStart(starts: string[]) {
  const parts = starts.map(partsOf);
  const mostCommon = (keys: string[]) =>
    keys.reduce((best, k) => (keys.filter((x) => x === k).length > keys.filter((x) => x === best).length ? k : best), keys[0]);
  const own = parts.filter((p) => !pushed(p.day));
  const wd = Number(mostCommon((own.length ? own : parts).map((p) => String(weekday(p.day)))));
  const [hour, minute] = mostCommon(parts.map((p) => `${p.hour}:${p.minute}`)).split(":").map(Number);
  const latest = parts[0].day;
  let back = latest;
  let gap = 0;
  while (weekday(back) !== wd) {
    back = addDays(back, -1);
    gap++;
  }
  const day = workingDay(back) === latest || gap <= 3 ? back : addDays(back, 7);
  return { day, hour, minute };
}

// First suggestion for a new booking: tomorrow at 09:00, past Sundays and red days (juldagen, nyårsafton ...).
export function firstSlot(today: string) {
  let day = addDays(today, 1);
  while (weekday(day) === 0 || isHoliday(day)) day = addDays(day, 1);
  return { day, hour: 9, minute: 0 };
}
