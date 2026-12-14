// Run with Node 24: node --import tsx --test tests/schedule.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { availableTimes, validDay } from "../api/_lib/schedule.ts";

const today = new Date("2026-12-13T16:00:00Z");
const monday = "2026-12-14";
const visit = (booking_time, experience, scheduled_minutes) => ({ booking_time, experience, scheduled_minutes });
const slots = (kind, minutes, busy = []) => availableTimes(monday, kind, minutes, busy, today);

test("studio service fits the entire shift", () => {
  assert.equal(slots("studio", 30).at(-1), "7:30 PM");
  assert.equal(slots("studio", 45).at(-1), "7:00 PM");
  assert.equal(slots("studio", 90).at(-1), "6:30 PM");
  assert(!slots("studio", 30, [visit("5:00 PM", "studio", 45)]).includes("5:30 PM"));
});
test("travel blocks both sides and exact boundaries stay open", () => {
  const busy = [visit("5:00 PM","mobile",60)];
  assert.deepEqual(slots("studio",30,busy),["3:00 PM","3:30 PM","4:00 PM","6:30 PM","7:00 PM","7:30 PM"]);
  assert.deepEqual(slots("mobile",30,busy),["3:30 PM","7:00 PM"]);
});
test("mobile cannot intrude on studio service or leave the shift", () => {
  const busy = [visit("5:00 PM","studio",60)];
  assert.deepEqual(slots("mobile",30,busy),["3:30 PM","4:00 PM","6:30 PM","7:00 PM"]);
});
test("weekend break, noon and travel", () => {
  const weekend = availableTimes("2026-12-13","mobile",60,[],today);
  assert(weekend.includes("12:00 PM"));
  assert(weekend.includes("1:30 PM"));
  assert(!weekend.includes("2:00 PM"));
  assert(!weekend.includes("5:00 PM"));
  assert(weekend.includes("5:30 PM"));
});
test("Pacific date and departure time, including daylight saving", () => {
  const evening = new Date("2026-12-15T01:10:00Z");
  assert.equal(availableTimes(monday,"mobile",30,[],evening)[0], "6:00 PM");
  assert.equal(availableTimes("2027-07-06","mobile",30,[],new Date("2027-07-07T00:10:00Z"))[0], "6:00 PM");
  assert(!validDay("2026-12-12",today));
  assert(!validDay("2027-02-29",today));
  assert(!validDay("2028-12-12",today));
});
