import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import {
  OTHER_ROOMS_KEY,
  activityMatchesRoomFilter,
  activityOccursOn,
  getSlotsOnDay,
  getDisplayRoomLabel
} from "../src/components/calendar/calendar-filters.ts";

const none = new Set<string>();

function act(reservations: any[], extra: any = {}) {
  return { id: "a", name: "A", date_start: "2025-09-01", date_end: "2025-09-04", reservations, ...extra };
}

test("no hidden room: every activity matches", () => {
  assert.equal(activityMatchesRoomFilter(act([{ room_name: "Salle A" }]), none), true);
  assert.equal(activityMatchesRoomFilter(act([]), none), true);
});

test("an activity is hidden only when all its rooms are hidden", () => {
  const a = act([{ room_name: "Salle A" }, { room_name: "Salle B" }]);
  assert.equal(activityMatchesRoomFilter(a, new Set(["Salle A"])), true);
  assert.equal(activityMatchesRoomFilter(a, new Set(["Salle A", "Salle B"])), false);
});

test("free-text rooms and activities without a room follow the 'other' group", () => {
  assert.equal(activityMatchesRoomFilter(act([{ room_name: "__other__", room_other_details: "Gymnase" }]), new Set([OTHER_ROOMS_KEY])), false);
  assert.equal(activityMatchesRoomFilter(act([]), new Set([OTHER_ROOMS_KEY])), false);
  assert.equal(activityMatchesRoomFilter(act([]), new Set(["Salle A"])), true);
});

test("with dated slots, only the booked days count (not the whole date range)", () => {
  const a = act([
    {
      room_name: "Salle A",
      slots: [
        { date: "2025-09-01", start_time: "09:00", end_time: "12:00" },
        { date: "2025-09-04", start_time: "18:00", end_time: "21:00" }
      ]
    }
  ]);
  assert.equal(activityOccursOn(a, "2025-09-01", none), true);
  assert.equal(activityOccursOn(a, "2025-09-02", none), false);
  assert.equal(activityOccursOn(a, "2025-09-04", none), true);
});

test("a day only counts when the slot is in a visible room", () => {
  const a = act([
    { room_name: "Salle A", slots: [{ date: "2025-09-01", start_time: "09:00", end_time: "12:00" }] },
    { room_name: "Salle B", slots: [{ date: "2025-09-02", start_time: "09:00", end_time: "12:00" }] }
  ]);
  const hideB = new Set(["Salle B"]);
  assert.equal(activityOccursOn(a, "2025-09-01", hideB), true);
  assert.equal(activityOccursOn(a, "2025-09-02", hideB), false);
});

test("without dated slots, falls back to the date_start..date_end range", () => {
  const a = act([{ room_name: "Salle A" }]);
  assert.equal(activityOccursOn(a, "2025-09-03", none), true);
  assert.equal(activityOccursOn(a, "2025-09-05", none), false);
});

test("getSlotsOnDay lists that day's slots in visible rooms, sorted by start time", () => {
  const a = act([
    { room_name: "Salle B", slots: [{ date: "2025-09-01", start_time: "13:00", end_time: "15:00" }] },
    { room_name: "Salle A", slots: [{ date: "2025-09-01", start_time: "08:00", end_time: "10:00" }] }
  ]);
  assert.deepEqual(
    getSlotsOnDay(a, "2025-09-01", none).map(s => `${s.room} ${s.start_time}`),
    ["Salle A 08:00", "Salle B 13:00"]
  );
  assert.deepEqual(
    getSlotsOnDay(a, "2025-09-01", new Set(["Salle A"])).map(s => s.room),
    ["Salle B"]
  );
});

test("the color room is the first visible one", () => {
  const a = act([{ room_name: "Salle A" }, { room_name: "Salle B" }]);
  assert.equal(getDisplayRoomLabel(a, none), "Salle A");
  assert.equal(getDisplayRoomLabel(a, new Set(["Salle A"])), "Salle B");
});
