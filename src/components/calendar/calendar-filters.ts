/**
 * calendar-filters.ts - Pure helpers (no DOM, no React) behind the calendar's room filter:
 * which rooms an activity uses, whether it occurs on a given day once the filter is applied,
 * and the time slots to show for that day. Kept out of calendar-view.tsx so they can be unit
 * tested directly.
 */
import { getReservationRoomLabel, OTHER_ROOM_VALUE } from "../../utils/activity-helpers.ts";

/** Filter key grouping free-text ("Autre") rooms and activities without any reserved room. */
export const OTHER_ROOMS_KEY = "__other_rooms__";

const HIDDEN_ROOMS_STORAGE_KEY = "outil_marie_calendar_hidden_rooms";

export interface DaySlot {
  room: string;
  start_time: string;
  end_time: string;
}

/** Filter key of one reservation: its configured room name, or OTHER_ROOMS_KEY for "Autre". */
export function reservationFilterKey(reservation: any): string {
  if (!reservation || !reservation.room_name || reservation.room_name === OTHER_ROOM_VALUE) return OTHER_ROOMS_KEY;
  return reservation.room_name;
}

/** The reservations of `act` still visible once rooms in `hiddenRooms` are filtered out. */
export function getVisibleReservations(act: any, hiddenRooms: ReadonlySet<string>): any[] {
  return (act.reservations || []).filter((r: any) => !hiddenRooms.has(reservationFilterKey(r)));
}

/** Whether `act` passes the room filter: it books at least one visible room (or, with no
 * reservation at all, the "other / no room" group is visible). */
export function activityMatchesRoomFilter(act: any, hiddenRooms: ReadonlySet<string>): boolean {
  if (hiddenRooms.size === 0) return true;
  const reservations = act.reservations || [];
  if (reservations.length === 0) return !hiddenRooms.has(OTHER_ROOMS_KEY);
  return getVisibleReservations(act, hiddenRooms).length > 0;
}

function hasDatedSlots(reservations: any[]): boolean {
  return reservations.some(r => (r.slots || []).some((s: any) => s && s.date));
}

/**
 * Whether `act` takes place on `dateStr` (YYYY-MM-DD) in a visible room. When the activity has
 * dated time slots, only those days count — so an activity booked on Monday and Thursday no
 * longer shows on Tuesday and Wednesday. Older activities without dated slots fall back to their
 * date_start..date_end range, as before.
 */
export function activityOccursOn(act: any, dateStr: string, hiddenRooms: ReadonlySet<string>): boolean {
  if (!activityMatchesRoomFilter(act, hiddenRooms)) return false;
  const reservations = act.reservations || [];
  if (hasDatedSlots(reservations)) {
    const visible = hiddenRooms.size === 0 ? reservations : getVisibleReservations(act, hiddenRooms);
    return visible.some((r: any) => (r.slots || []).some((s: any) => s && s.date === dateStr));
  }
  const start = act.date_start || "";
  const end = act.date_end || start;
  return start !== "" && dateStr >= start && dateStr <= end;
}

/** Time slots of `act` on `dateStr` in visible rooms, sorted by start time. */
export function getSlotsOnDay(act: any, dateStr: string, hiddenRooms: ReadonlySet<string>): DaySlot[] {
  const slots: DaySlot[] = [];
  getVisibleReservations(act, hiddenRooms).forEach((r: any) => {
    (r.slots || []).forEach((s: any) => {
      if (s && s.date === dateStr && (s.start_time || s.end_time)) {
        slots.push({ room: getReservationRoomLabel(r), start_time: s.start_time || "", end_time: s.end_time || "" });
      }
    });
  });
  return slots.sort((a, b) => a.start_time.localeCompare(b.start_time));
}

/** Room whose color represents `act` in the grid: its first visible room. */
export function getDisplayRoomLabel(act: any, hiddenRooms: ReadonlySet<string>): string {
  const visible = getVisibleReservations(act, hiddenRooms);
  return getReservationRoomLabel(visible[0] || (act.reservations || [])[0]);
}

// The filter stores the rooms that are HIDDEN rather than the ones shown, so a room added later
// in Configuration is visible by default instead of silently filtered out. Saved per device
// (localStorage), like other view preferences.
export function loadHiddenRooms(): Set<string> {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(HIDDEN_ROOMS_STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter(v => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveHiddenRooms(hidden: ReadonlySet<string>): void {
  try {
    localStorage.setItem(HIDDEN_ROOMS_STORAGE_KEY, JSON.stringify([...hidden]));
  } catch {
    // Storage unavailable (private mode, tests): the filter simply isn't remembered.
  }
}
