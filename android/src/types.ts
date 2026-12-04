export type Role = "admin" | "frontdesk";
export type Status = "new" | "contacted" | "confirmed" | "cancelled";

export const STATUSES: Status[] = ["new", "contacted", "confirmed", "cancelled"];

export const SPACES = [
  { key: "full-property", label: "Full property" },
  { key: "rooms", label: "Rooms" },
  { key: "dormitory", label: "Dormitory" },
  { key: "hall", label: "Full hall" },
  { key: "half-hall", label: "Half hall" },
  { key: "lawn", label: "Lawn" },
] as const;

export type ExtraCharge = {
  id: string;
  label: string;
  rate: number;
  quantity: number;
  amount: number;
};

export type Booking = {
  id: string;
  name: string;
  email: string;
  phone: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  guests: number;
  selections: string[];
  roomCount: number;
  extendedLawn: boolean;
  extraCharges: ExtraCharge[];
  extraChargeTotal: number;
  discount: number;
  advanceAmount: number;
  paymentMode: "cash" | "online" | null;
  utrNumber: string;
  finalAmount: number;
  balanceAmount: number;
  notes: string;
  status: Status;
  selectionCosts: Record<string, number>;
  extendedLawnCost: number | null;
  totalCost: number | null;
  internalNotes: string;
  createdAt: string;
  billingUnits: number;
  // True while a booking created on this device has not reached the server.
  local?: boolean;
};

// Fields the app may change on an existing booking; sent as one PATCH.
export type BookingPatch = Partial<
  Pick<
    Booking,
    | "status"
    | "internalNotes"
    | "extraCharges"
    | "discount"
    | "advanceAmount"
    | "paymentMode"
    | "utrNumber"
    | "selectionCosts"
    | "extendedLawnCost"
  >
>;

export type NewBooking = {
  name: string;
  email: string;
  phone: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  guests: string;
  selections: string[];
  roomCount: number;
  extendedLawn: boolean;
  notes: string;
};

export type CreateOp = { localId: string; payload: NewBooking; at: number };
export type PatchOp = { bookingId: string; fields: BookingPatch; at: number };
export type Rejected = { bookingId: string; name: string; message: string; at: number };

export type AppState = {
  apiUrl: string;
  bookings: Booking[];
  creates: CreateOp[];
  patches: PatchOp[];
  rejected: Rejected[];
  lastSync: number | null;
  staff: { id: string; name: string; email: string; role: Role } | null;
};
