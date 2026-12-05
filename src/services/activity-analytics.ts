/**
 * activity-analytics.ts - Derived, management-oriented facts about one activity, shared by the
 * dashboard (dashboard-analytics.ts) and the Excel export, so both always agree:
 *
 *  - hours of room occupation, split day / evening (by each time slot's start time);
 *  - billing status: facturée / à facturer / non facturée;
 *  - client category (the pricing-grid client type picked on its room tariff, e.g. "OBNL");
 *  - month (YYYY-MM) the activity is reported under.
 *
 * Pure functions (no DOM, no appState writes) so they're unit-testable.
 */
import { getActivePricingGrid } from "../state/pricing.ts";
import { calculateHoursFromTimes } from "../utils/format.ts";

/** Default start of "evening" activities; a slot starting at or after this time is an evening slot. */
export const DEFAULT_EVENING_START = "17:00";

export type BillingStatus = "billed" | "to_bill" | "not_billed";

export const BILLING_STATUS_LABELS: Record<BillingStatus, string> = {
  billed: "Facturée",
  to_bill: "À facturer",
  not_billed: "Non facturée (sans frais)"
};

const BILLED_STATES = new Set(["facturee", "terminee"]);

const MONTH_LABELS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Total of the activity's billing lines (what "Revenus totaux saisis" has always summed). */
export function getActivityRevenue(act: any): number {
  return (act.distributions || []).reduce((sum: number, d: any) => sum + (Number(d.amount) || 0), 0);
}

/**
 * - "not_billed": nothing to bill (no amount on the activity: internal/free use);
 * - "billed": an amount exists and the activity reached the "facturée"/"terminée" state (or has
 *   a billing date);
 * - "to_bill": an amount exists but hasn't been billed yet.
 */
export function getBillingStatus(act: any): BillingStatus {
  if (getActivityRevenue(act) <= 0) return "not_billed";
  if (BILLED_STATES.has(act.state) || act.billed_at) return "billed";
  return "to_bill";
}

export function isEveningSlot(slot: { start_time?: string }, eveningStart: string = DEFAULT_EVENING_START): boolean {
  return !!slot.start_time && slot.start_time >= eveningStart;
}

export function getClientTypeLabel(clientType: string | undefined): string {
  return clientType === "interne" ? "Interne" : clientType === "externe" ? "Externe" : "Non précisé";
}

/**
 * Client category: the pricing-grid client type selected on the first reservation that has one
 * (tariff_id is "<parameterId>::<clientTypeId>"), resolved by name in that room's grid in effect
 * at the activity's date. Falls back to Interne / Externe when no tariff category was chosen.
 */
export function getClientCategory(act: any, rooms: any[]): string {
  for (const r of act.reservations || []) {
    const parts = typeof r.tariff_id === "string" ? r.tariff_id.split("::") : [];
    if (parts.length !== 2) continue;
    const room = rooms.find(room => room.name === r.room_name);
    const grid = room ? getActivePricingGrid(room, act.date_start || "") : null;
    const ct = grid?.client_types?.find((c: any) => c.id === parts[1]);
    if (ct?.name) return ct.name;
  }
  return getClientTypeLabel(act.client_type);
}

/** "YYYY-MM" the activity is reported under (its start date), or "" if it has none. */
export function getActivityMonth(act: any): string {
  return typeof act.date_start === "string" && act.date_start.length >= 7 ? act.date_start.slice(0, 7) : "";
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return month;
  return `${MONTH_LABELS_FR[m - 1]} ${y}`;
}

export interface SlotFilter {
  room?: string; // "" or undefined = every room
  timeOfDay?: "all" | "day" | "evening";
  eveningStart?: string;
}

export interface ActivityHours {
  total: number;
  day: number;
  evening: number;
  /** Hours per room label, split day / evening. */
  byRoom: Record<string, { day: number; evening: number }>;
  /** Whether at least one slot / reservation matched the filter. */
  matched: boolean;
}

/** Hours of room occupation of `act`, counting only slots that pass `filter`. */
export function getActivityHours(act: any, filter: SlotFilter = {}): ActivityHours {
  const eveningStart = filter.eveningStart || DEFAULT_EVENING_START;
  const timeOfDay = filter.timeOfDay || "all";
  const result: ActivityHours = { total: 0, day: 0, evening: 0, byRoom: {}, matched: false };

  for (const r of act.reservations || []) {
    const roomName = r.room_name === "__other__" ? r.room_other_details || "Autre" : r.room_name || "Sans salle";
    if (filter.room && r.room_name !== filter.room) continue;
    const slots = r.slots || [];
    // A reservation without time slots still counts as a match for a pure room filter.
    if (slots.length === 0 && timeOfDay === "all") result.matched = true;
    for (const s of slots) {
      const evening = isEveningSlot(s, eveningStart);
      if (timeOfDay === "day" && evening) continue;
      if (timeOfDay === "evening" && !evening) continue;
      result.matched = true;
      const hours = calculateHoursFromTimes(s.start_time, s.end_time);
      result.total += hours;
      if (evening) result.evening += hours;
      else result.day += hours;
      const entry = result.byRoom[roomName] || (result.byRoom[roomName] = { day: 0, evening: 0 });
      if (evening) entry.evening += hours;
      else entry.day += hours;
    }
  }
  return result;
}

/** "Jour", "Soir" or "Jour et soir" for an activity, from its slots' start times. */
export function getTimeOfDayLabel(act: any, eveningStart: string = DEFAULT_EVENING_START): string {
  const hours = getActivityHours(act, { eveningStart });
  if (hours.day > 0 && hours.evening > 0) return "Jour et soir";
  if (hours.evening > 0) return "Soir";
  if (hours.day > 0) return "Jour";
  return "";
}
