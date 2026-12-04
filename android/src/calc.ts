import type { Booking, BookingPatch, ExtraCharge, NewBooking } from "./types";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function billingUnits(startDate: string, endDate: string) {
  if (startDate === endDate) return 1;
  const days = Math.round(
    (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) /
      86400000,
  );
  return Math.max(1, days);
}

export function withAmounts(charges: ExtraCharge[]): ExtraCharge[] {
  return charges.map((c) => ({ ...c, amount: c.rate * c.quantity }));
}

// Mirrors the server's derived-amount maths so totals stay correct offline.
export function applyPatch(booking: Booking, fields: BookingPatch): Booking {
  const next: Booking = { ...booking, ...fields };
  if (fields.extraCharges) next.extraCharges = withAmounts(fields.extraCharges);
  if (fields.selectionCosts !== undefined || fields.extendedLawnCost !== undefined) {
    next.totalCost =
      sum(Object.values(next.selectionCosts)) + (next.extendedLawnCost ?? 0);
  }
  next.extraChargeTotal = sum(next.extraCharges.map((c) => c.amount));
  next.finalAmount = Math.max(
    0,
    (next.totalCost ?? 0) + next.extraChargeTotal - next.discount,
  );
  next.balanceAmount = Math.max(0, next.finalAmount - next.advanceAmount);
  return next;
}

export function bookingFromDraft(localId: string, draft: NewBooking): Booking {
  return {
    id: localId,
    name: draft.name.trim(),
    email: draft.email.trim().toLowerCase(),
    phone: draft.phone.trim(),
    startDate: draft.startDate,
    startTime: draft.startTime,
    endDate: draft.endDate,
    endTime: draft.endTime,
    guests: Number(draft.guests),
    selections: draft.selections,
    roomCount: draft.selections.includes("rooms") ? draft.roomCount : 0,
    extendedLawn: draft.extendedLawn,
    extraCharges: [],
    extraChargeTotal: 0,
    discount: 0,
    advanceAmount: 0,
    paymentMode: null,
    utrNumber: "",
    finalAmount: 0,
    balanceAmount: 0,
    notes: draft.notes.trim(),
    status: "new",
    selectionCosts: {},
    extendedLawnCost: null,
    totalCost: null,
    internalNotes: "",
    createdAt: new Date().toISOString(),
    billingUnits: billingUnits(draft.startDate, draft.endDate),
    local: true,
  };
}

export function validateDraft(d: NewBooking): string | null {
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (d.name.trim().length < 2) return "Enter the customer's name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return "Enter a valid email.";
  if (d.phone.trim().length < 7) return "Enter a valid phone number.";
  if (!date.test(d.startDate) || !date.test(d.endDate)) return "Dates must be YYYY-MM-DD.";
  if (!time.test(d.startTime) || !time.test(d.endTime)) return "Times must be HH:MM (24h).";
  if (
    Date.parse(`${d.endDate}T${d.endTime}:00Z`) <=
    Date.parse(`${d.startDate}T${d.startTime}:00Z`)
  )
    return "The event must end after it starts.";
  const guests = Number(d.guests);
  if (!Number.isInteger(guests) || guests < 1) return "Enter the number of guests.";
  if (d.selections.length === 0) return "Select at least one space.";
  if (d.selections.includes("full-property") && d.selections.length > 1)
    return "Full property cannot be combined with other spaces.";
  if (d.selections.includes("rooms") && (d.roomCount < 1 || d.roomCount > 8))
    return "Rooms must be between 1 and 8.";
  const hasLawn = d.selections.includes("lawn") || d.selections.includes("full-property");
  if (d.extendedLawn && !hasLawn) return "Extended lawn needs a lawn selection.";
  return null;
}

export const money = (n: number | null | undefined) =>
  `₹${Math.round(n ?? 0).toLocaleString("en-IN")}`;
