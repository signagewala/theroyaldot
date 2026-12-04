"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

const selectionTitles: Record<string, string> = {
  "full-property": "The complete property",
  hall: "Full banquet hall",
  "half-hall": "Half banquet hall",
  lawn: "The garden lawn",
  rooms: "Guest rooms",
  dormitory: "Dormitory",
};

const statusLabels: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

const editableSpaces = [
  { id: "full-property", title: "The complete property" },
  { id: "rooms", title: "Guest rooms" },
  { id: "dormitory", title: "Dormitory" },
  { id: "hall", title: "Full banquet hall" },
  { id: "half-hall", title: "Half banquet hall" },
  { id: "lawn", title: "The garden lawn" },
];

const defaultExtraCharges = [
  {
    id: "waiters",
    label: "Waiters",
    rate: 500,
    quantity: 10,
    editableLabel: false,
  },
  {
    id: "cleaner",
    label: "Cleaner",
    rate: 500,
    quantity: 10,
    editableLabel: false,
  },
  {
    id: "stage",
    label: "Stage",
    rate: 5000,
    quantity: 1,
    editableLabel: false,
  },
  { id: "dj", label: "DJ", rate: 10000, quantity: 1, editableLabel: false },
  {
    id: "lights",
    label: "Lights",
    rate: 8000,
    quantity: 1,
    editableLabel: false,
  },
  {
    id: "bistar",
    label: "Bistar",
    rate: 100,
    quantity: 10,
    editableLabel: false,
  },
  {
    id: "diesel",
    label: "Diesel",
    rate: 100,
    quantity: 100,
    editableLabel: false,
  },
  {
    id: "counters",
    label: "Counters",
    rate: 500,
    quantity: 35,
    editableLabel: false,
  },
  {
    id: "catering",
    label: "Catering",
    rate: 1000,
    quantity: 100,
    editableLabel: false,
  },
  { id: "others", label: "Others", rate: 0, quantity: 1, editableLabel: true },
];

type Booking = {
  id: string;
  name: string;
  email: string;
  phone: string;
  eventDate: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  billingUnits: number;
  guests: number;
  selections: string[];
  extendedLawn: boolean;
  notes: string;
  status: string;
  selectionCosts: Record<string, number>;
  extendedLawnCost: number | null;
  totalCost: number | null;
  internalNotes: string;
  createdAt: string;
  roomCount: number;
  extraCharges: ExtraCharge[];
  extraChargeTotal: number;
  discount: number;
  advanceAmount: number;
  paymentMode: "cash" | "online" | null;
  utrNumber: string;
  finalAmount: number;
  balanceAmount: number;
  defaultChargesInitialized?: boolean;
};

type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "frontdesk";
  active: boolean;
};

type ExtraCharge = {
  id: string;
  label: string;
  rate: number;
  quantity: number;
  amount: number;
};

type ExtraChargeOption = {
  id: string;
  label: string;
  rate: number;
  quantity: number;
  editableLabel: boolean;
};

type PaymentMode = "cash" | "online" | null;

type BookingDraft = {
  status: string;
  internalNotes: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  selections: string[];
  roomCount: number;
  extendedLawn: boolean;
  selectionCosts: Record<string, number>;
  extendedLawnCost: number | null;
  discount: number;
  advanceAmount: number;
  paymentMode: PaymentMode;
  utrNumber: string;
};

type BookingEstimate = {
  selectionCosts: Record<string, number>;
  baseCost: number;
  extraChargeTotal: number;
  discount: number;
  advanceAmount: number;
  finalAmount: number;
  balanceAmount: number;
  extendedLawnCost: number | null;
};

type NewBookingForm = {
  name: string;
  email: string;
  phone: string;
  guests: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  selections: string[];
  roomCount: number;
  extendedLawn: boolean;
  notes: string;
  discount: number;
  advanceAmount: number;
  paymentMode: PaymentMode;
  utrNumber: string;
};

const NEW_BOOKING_CHARGES_KEY = "__new_booking__";

let localUniqueId = 0;

function createUniqueId(prefix: string) {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  localUniqueId += 1;
  return `${prefix}-${localUniqueId}`;
}

export default function AdminDashboard({
  name,
  role,
}: {
  name: string;
  role: "admin" | "frontdesk";
}) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const toggleBookingExpanded = (bookingId: string) => () => {
    setActiveBookingId((current) => (current === bookingId ? null : bookingId));
  };
  const [activeTab, setActiveTab] = useState<"bookings" | "pricing" | "team">(
    "bookings",
  );
  const [defaultSelectionCosts, setDefaultSelectionCosts] = useState<
    Record<string, number>
  >({});
  const [defaultExtendedLawnCost, setDefaultExtendedLawnCost] = useState<
    number | null
  >(null);
  const [defaultRoomCost, setDefaultRoomCost] = useState<number | null>(null);
  const [defaultDormitoryCost, setDefaultDormitoryCost] = useState<
    number | null
  >(null);
  const [extraChargeOptions, setExtraChargeOptions] =
    useState<ExtraChargeOption[]>(defaultExtraCharges);
  const [chargesByBooking, setChargesByBooking] = useState<
    Record<string, ExtraCharge[]>
  >({});
  const [bookingDrafts, setBookingDrafts] = useState<
    Record<string, BookingDraft>
  >({});
  const [selectedCharge, setSelectedCharge] = useState<Record<string, string>>(
    {},
  );
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showCreateBookingForm, setShowCreateBookingForm] = useState(false);
  const [creatingBooking, setCreatingBooking] = useState(false);
  const [newBookingForm, setNewBookingForm] = useState<NewBookingForm>(() =>
    createNewBookingForm(),
  );
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function loadInitialData() {
      try {
        const responses =
          role === "admin"
            ? await Promise.all([
                fetch("/api/admin/bookings", { cache: "no-store" }),
                fetch("/api/admin/users", { cache: "no-store" }),
                fetch("/api/admin/pricing", { cache: "no-store" }),
              ])
            : await Promise.all([
                fetch("/api/admin/bookings", { cache: "no-store" }),
                fetch("/api/admin/pricing", { cache: "no-store" }),
              ]);

        const bookingResult = await responses[0].json();
        if (!responses[0].ok)
          throw new Error(bookingResult.error || "Unable to load bookings.");

        if (!cancelled) {
          setBookings(bookingResult.bookings);
          setChargesByBooking((current) => {
            const next = { ...current };
            for (const booking of bookingResult.bookings as Booking[]) {
              if (booking.extraCharges?.length) {
                next[booking.id] = booking.extraCharges;
              } else if (!next[booking.id]?.length) {
                next[booking.id] = [];
              }
            }
            return next;
          });
        }

        if (role === "admin" && responses[1]) {
          const userResult = await responses[1].json();
          if (!responses[1].ok)
            throw new Error(userResult.error || "Unable to load team members.");
          if (!cancelled) setUsers(userResult.users);
        }

        const pricingIndex = role === "admin" ? 2 : 1;
        if (responses[pricingIndex]) {
          const pricingResult = await responses[pricingIndex].json();
          if (!responses[pricingIndex].ok)
            throw new Error(
              pricingResult.error || "Unable to load suggested costs.",
            );
          if (!cancelled) {
            setDefaultSelectionCosts(pricingResult.selectionCosts || {});
            setDefaultExtendedLawnCost(pricingResult.extendedLawnCost ?? null);
            setDefaultRoomCost(pricingResult.roomCostPerRoom ?? null);
            setDefaultDormitoryCost(pricingResult.dormitoryCost ?? null);
            if (Array.isArray(pricingResult.extraCharges)) {
              setExtraChargeOptions(pricingResult.extraCharges);
              setChargesByBooking((current) => {
                const next = { ...current };
                for (const booking of bookingResult.bookings as Booking[]) {
                  if (
                    booking.extraCharges?.length === 0 &&
                    booking.defaultChargesInitialized !== true
                  ) {
                    next[booking.id] = createDefaultCharges(
                      booking.id,
                      pricingResult.extraCharges,
                    );
                  }
                }
                return next;
              });
            }
          }
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load dashboard.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [role]);

  async function updateBooking(id: string, body: object) {
    setError("");
    const response = await fetch(`/api/admin/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Unable to update booking.");
    await loadBookings();
  }

  function updateBookingDraft(
    booking: Booking,
    updater: (current: BookingDraft) => BookingDraft,
  ) {
    setBookingDrafts((current) => {
      const existing = current[booking.id] ?? createBookingDraft(booking);
      return {
        ...current,
        [booking.id]: updater(existing),
      };
    });
  }

  function getBookingDraft(booking: Booking) {
    return bookingDrafts[booking.id] ?? createBookingDraft(booking);
  }

  async function saveBooking(booking: Booking, draft: BookingDraft) {
    setError("");
    setSuccessMessage("");
    const selections = normalizeSelections(draft.selections);
    const hasLawn =
      selections.includes("lawn") || selections.includes("full-property");
    const extendedLawn = hasLawn ? draft.extendedLawn : false;

    const extraCharges = (chargesByBooking[booking.id] || []).map((charge) => ({
      ...charge,
      amount: charge.rate * charge.quantity,
    }));

    const body: Record<string, unknown> = {
      status: draft.status,
      internalNotes: draft.internalNotes,
      startDate: draft.startDate,
      startTime: draft.startTime,
      endDate: draft.endDate,
      endTime: draft.endTime,
      selections,
      roomCount: selections.includes("rooms")
        ? clampRoomCount(draft.roomCount)
        : 0,
      extendedLawn,
      extraCharges,
      discount: normalizeNonNegative(draft.discount),
      advanceAmount: normalizeNonNegative(draft.advanceAmount),
      paymentMode: draft.paymentMode,
      utrNumber: draft.utrNumber,
    };

    if (role === "admin") {
      const selectionCosts: Record<string, number> = {};
      for (const selection of selections) {
        selectionCosts[selection] = normalizeNonNegative(
          draft.selectionCosts[selection],
        );
      }

      body.selectionCosts = selectionCosts;
      body.extendedLawnCost =
        extendedLawn && draft.extendedLawnCost !== null
          ? normalizeNonNegative(draft.extendedLawnCost)
          : null;
    }

    try {
      await updateBooking(booking.id, body);
      setBookingDrafts((current) => {
        const next = { ...current };
        delete next[booking.id];
        return next;
      });
      setSuccessMessage("Booking saved successfully.");
      alert("Booking saved successfully.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save booking.",
      );
    }
  }

  async function saveDefaultPricing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);

    const selectionCosts: Record<string, number> = {
      "full-property": Number(data.get("cost-full-property") || 0),
      hall: Number(data.get("cost-hall") || 0),
      "half-hall": Number(data.get("cost-half-hall") || 0),
      lawn: Number(data.get("cost-lawn") || 0),
    };
    const lawnValue = data.get("cost-extended-lawn");
    const roomCost = Number(data.get("cost-per-room") || 0);
    const dormitoryCost = Number(data.get("cost-dormitory") || 0);

    try {
      const response = await fetch("/api/admin/pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectionCosts,
          extendedLawnCost: lawnValue === "" ? null : Number(lawnValue || 0),
          roomCostPerRoom: roomCost,
          dormitoryCost,
          extraCharges: extraChargeOptions,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to save suggested costs.");

      setDefaultSelectionCosts(selectionCosts);
      setDefaultRoomCost(roomCost);
      setDefaultDormitoryCost(dormitoryCost);
      setDefaultExtendedLawnCost(
        lawnValue === "" ? null : Number(lawnValue || 0),
      );
    } catch (pricingError) {
      setError(
        pricingError instanceof Error
          ? pricingError.message
          : "Unable to save suggested costs.",
      );
    }
  }

  async function addTeamMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          password: data.get("password"),
          role: data.get("role"),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to add team member.");
      form.reset();
      await loadUsers();
    } catch (teamError) {
      setError(
        teamError instanceof Error
          ? teamError.message
          : "Unable to add team member.",
      );
    }
  }

  async function loadBookings() {
    const response = await fetch("/api/admin/bookings", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Unable to load bookings.");
    setBookings(result.bookings);
    setChargesByBooking((current) => {
      const next = { ...current };
      for (const booking of result.bookings as Booking[]) {
        if (booking.extraCharges?.length) {
          next[booking.id] = booking.extraCharges;
        } else if (!next[booking.id]?.length) {
          next[booking.id] = createDefaultCharges(
            booking.id,
            extraChargeOptions,
          );
        }
      }
      return next;
    });
  }

  async function loadUsers() {
    if (role !== "admin") return;
    const response = await fetch("/api/admin/users", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Unable to load team members.");
    setUsers(result.users);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
  }

  function addCharge(booking: Booking) {
    const type = selectedCharge[booking.id] || "";
    addChargeByOption(booking.id, type);
  }

  function addChargeByOption(bookingId: string, type: string) {
    if (!type) return;

    const option = extraChargeOptions.find((item) => item.id === type);
    if (!option) return;

    const uniqueId = createUniqueId(option.id);

    const charge: ExtraCharge = {
      id: `${option.id}-${uniqueId}`,
      label: option.label,
      rate: option.rate,
      quantity: option.quantity,
      amount: option.rate * option.quantity,
    };

    setChargesByBooking((current) => ({
      ...current,
      [bookingId]: [...(current[bookingId] || []), charge],
    }));
  }

  function addCustomCharge(booking: Booking) {
    addCustomChargeForBooking(booking.id);
  }

  function addCustomChargeForBooking(bookingId: string) {
    const uniqueId = createUniqueId("custom");

    setChargesByBooking((current) => ({
      ...current,
      [bookingId]: [
        ...(current[bookingId] || []),
        {
          id: `custom-${uniqueId}`,
          label: "",
          rate: 0,
          quantity: 1,
          amount: 0,
        },
      ],
    }));
  }

  function addNewBookingCharge() {
    const type = selectedCharge[NEW_BOOKING_CHARGES_KEY] || "";
    addChargeByOption(NEW_BOOKING_CHARGES_KEY, type);
  }

  function addNewBookingCustomCharge() {
    addCustomChargeForBooking(NEW_BOOKING_CHARGES_KEY);
  }

  function updateCharge(
    bookingId: string,
    chargeId: string,
    field: "label" | "rate" | "quantity",
    value: string,
  ) {
    setChargesByBooking((current) => ({
      ...current,
      [bookingId]: (current[bookingId] || []).map((charge) => {
        if (charge.id !== chargeId) return charge;
        if (field === "label") return { ...charge, label: value };
        const numberValue = Math.max(0, Number(value || 0));
        const updated = { ...charge, [field]: numberValue };
        return { ...updated, amount: updated.rate * updated.quantity };
      }),
    }));
  }

  function removeCharge(bookingId: string, chargeId: string) {
    setChargesByBooking((current) => ({
      ...current,
      [bookingId]: (current[bookingId] || []).filter(
        (charge) => charge.id !== chargeId,
      ),
    }));
  }

  function addExtraChargeOption() {
    const uniqueId =
      typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : `charge-option-${Date.now()}`;
    setExtraChargeOptions((current) => [
      ...current,
      {
        id: uniqueId,
        label: "New charge",
        rate: 0,
        quantity: 1,
        editableLabel: true,
      },
    ]);
  }

  function updateExtraChargeOption(
    id: string,
    field: "label" | "rate" | "quantity",
    value: string,
  ) {
    setExtraChargeOptions((current) =>
      current.map((option) => {
        if (option.id !== id) return option;
        if (field === "label") return { ...option, label: value };
        return { ...option, [field]: Math.max(0, Number(value || 0)) };
      }),
    );
  }

  function removeExtraChargeOption(id: string) {
    setExtraChargeOptions((current) =>
      current.filter((option) => option.id !== id),
    );
  }

  async function saveExtraChargeOptions() {
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectionCosts: defaultSelectionCosts,
          extendedLawnCost: defaultExtendedLawnCost,
          roomCostPerRoom: defaultRoomCost,
          dormitoryCost: defaultDormitoryCost,
          extraCharges: extraChargeOptions,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to save Other Charges.");
      setSuccessMessage("Other Charges catalogue saved successfully.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save Other Charges.",
      );
    }
  }

  const calendarStart = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1 -
      new Date(
        calendarMonth.getFullYear(),
        calendarMonth.getMonth(),
        1,
      ).getDay(),
  );
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(calendarStart);
    date.setDate(calendarStart.getDate() + index);
    return date;
  });

  const selectedBookings = selectedDate
    ? bookings.filter((booking) => bookingCoversDate(booking, selectedDate))
    : [];
  const newBookingCharges = chargesByBooking[NEW_BOOKING_CHARGES_KEY] || [];
  const newBookingDraft: BookingDraft = {
    status: "contacted",
    internalNotes: "",
    startDate: newBookingForm.startDate,
    startTime: newBookingForm.startTime,
    endDate: newBookingForm.endDate,
    endTime: newBookingForm.endTime,
    selections: newBookingForm.selections,
    roomCount: newBookingForm.roomCount,
    extendedLawn: newBookingForm.extendedLawn,
    selectionCosts: {},
    extendedLawnCost: null,
    discount: newBookingForm.discount,
    advanceAmount: newBookingForm.advanceAmount,
    paymentMode: newBookingForm.paymentMode,
    utrNumber: newBookingForm.utrNumber,
  };
  const newBookingEstimate = calculateBookingEstimate({
    role: "frontdesk",
    draft: newBookingDraft,
    defaultSelectionCosts,
    defaultRoomCost,
    defaultDormitoryCost,
    defaultExtendedLawnCost,
    extraCharges: newBookingCharges,
  });

  function changeCalendarMonth(offset: number) {
    setCalendarMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1),
    );
    setSelectedDate(null);
    setShowCreateBookingForm(false);
  }

  function openCreateBookingForm() {
    if (!selectedDate) return;
    setNewBookingForm(createNewBookingForm(selectedDate));
    setChargesByBooking((current) => ({
      ...current,
      [NEW_BOOKING_CHARGES_KEY]: [],
    }));
    setSelectedCharge((current) => ({
      ...current,
      [NEW_BOOKING_CHARGES_KEY]: "",
    }));
    setShowCreateBookingForm(true);
  }

  function toggleNewBookingSelection(selection: string, checked: boolean) {
    setNewBookingForm((current) => {
      const nextSelections = checked
        ? normalizeSelections([...current.selections, selection])
        : current.selections.filter((item) => item !== selection);

      const hasLawn =
        nextSelections.includes("lawn") ||
        nextSelections.includes("full-property");

      return {
        ...current,
        selections: nextSelections,
        extendedLawn: hasLawn ? current.extendedLawn : false,
      };
    });
  }

  async function createBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");
    setCreatingBooking(true);

    try {
      const extraCharges = (chargesByBooking[NEW_BOOKING_CHARGES_KEY] || [])
        .map((charge) => ({
          ...charge,
          label: charge.label.trim(),
          amount: charge.rate * charge.quantity,
        }))
        .filter((charge) => charge.label.length > 0);

      const roomCount = newBookingForm.selections.includes("rooms")
        ? clampRoomCount(newBookingForm.roomCount)
        : 0;
      const hasLawn =
        newBookingForm.selections.includes("lawn") ||
        newBookingForm.selections.includes("full-property");
      const response = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newBookingForm.name,
          email: newBookingForm.email,
          phone: newBookingForm.phone,
          guests: newBookingForm.guests,
          eventDate: newBookingForm.startDate,
          startDate: newBookingForm.startDate,
          startTime: newBookingForm.startTime,
          endDate: newBookingForm.endDate,
          endTime: newBookingForm.endTime,
          selections: normalizeSelections(newBookingForm.selections),
          roomCount,
          extendedLawn: hasLawn ? newBookingForm.extendedLawn : false,
          notes: newBookingForm.notes,
          extraCharges,
          discount: normalizeNonNegative(newBookingForm.discount),
          advanceAmount: normalizeNonNegative(newBookingForm.advanceAmount),
          paymentMode: newBookingForm.paymentMode,
          utrNumber: newBookingForm.utrNumber,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to create booking.");
      }

      await loadBookings();
      if (newBookingForm.startDate) {
        setSelectedDate(newBookingForm.startDate);
      }
      if (typeof result.id === "string") {
        setActiveBookingId(result.id);
      }
      setShowCreateBookingForm(false);
      setNewBookingForm(createNewBookingForm(selectedDate || undefined));
      setChargesByBooking((current) => {
        const next = { ...current };
        delete next[NEW_BOOKING_CHARGES_KEY];
        return next;
      });
      setSelectedCharge((current) => {
        const next = { ...current };
        delete next[NEW_BOOKING_CHARGES_KEY];
        return next;
      });
      setSuccessMessage("Booking created successfully.");
      alert("Booking created successfully.");
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Unable to create booking.",
      );
    } finally {
      setCreatingBooking(false);
    }
  }

  function toDateKey(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function bookingCoversDate(booking: Booking, dateKey: string) {
    const start = booking.startDate || booking.eventDate;
    const end = booking.endDate || booking.eventDate;
    return Boolean(start && end && dateKey >= start && dateKey <= end);
  }

  if (loading)
    return <main className="staff-loading">Loading staff portal…</main>;

  return (
    <main className="staff-dashboard">
      <header hidden={role === "frontdesk"} className="staff-header">
        <Link className="staff-brand" href="/">
          THE ROYAL DOT
        </Link>
        <div>
          <strong>{name}</strong>
          <span>
            {role === "admin" ? "Administrator" : "Front Desk Officer"}
          </span>
        </div>
        <button type="button" onClick={logout}>
          Sign out
        </button>
      </header>

      <div className="">
        <div hidden={role === "frontdesk"} className="staff-tabs ">
          <button
            className={activeTab === "bookings" ? "active" : ""}
            onClick={() => setActiveTab("bookings")}
          >
            Booking enquiries
          </button>
          {role === "admin" && (
            <>
              <button
                className={activeTab === "team" ? "active" : ""}
                onClick={() => setActiveTab("team")}
              >
                Team members
              </button>
              <button
                className={activeTab === "pricing" ? "active" : ""}
                onClick={() => setActiveTab("pricing")}
              >
                Suggested pricing
              </button>
            </>
          )}
        </div>

        {error && (
          <p className="staff-form-error" role="alert">
            {error}
          </p>
        )}
        {successMessage && (
          <p className="staff-form-success" role="alert">
            {successMessage}
          </p>
        )}

        {activeTab === "bookings" ? (
          <section>
            {/* <div className="staff-section-heading">
              <div>
                <p className="eyebrow">PRIVATE STAFF VIEW</p>
                <h1>Booking enquiries</h1>
              </div>
              <span>{bookings.length} requests</span>
            </div> */}

            <div className="booking-calendar">
              <div className="booking-calendar-header">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => changeCalendarMonth(-1)}
                >
                  ‹
                </button>
                <h2 className="flex items-center gap-2 justify-center">
                  <span>
                    {calendarMonth.toLocaleDateString("en-IN", {
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                  <span className="w-8 h-8 flex items-center justify-center rounded-full bg-yellow-500 text-black">
                    {
                      bookings.filter((booking) => booking.status === "new")
                        .length
                    }
                  </span>
                </h2>

                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => changeCalendarMonth(1)}
                >
                  ›
                </button>
              </div>

              <div className="booking-calendar-weekdays" aria-hidden="true">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (weekday) => (
                    <span key={weekday}>{weekday}</span>
                  ),
                )}
              </div>

              <div className="booking-calendar-grid">
                {calendarDays.map((date) => {
                  const dateKey = toDateKey(date);
                  const dateBookings = bookings.filter((booking) =>
                    bookingCoversDate(booking, dateKey),
                  );
                  const statuses = new Set(
                    dateBookings.map((booking) => booking.status),
                  );
                  const dateClass = statuses.has("confirmed")
                    ? "calendar-confirmed"
                    : statuses.has("new")
                      ? "calendar-new"
                      : statuses.has("contacted")
                        ? "calendar-contacted"
                        : statuses.has("cancelled")
                          ? "calendar-cancelled"
                          : "";

                  return (
                    <button
                      type="button"
                      key={dateKey}
                      className={`booking-calendar-day ${
                        date.getMonth() === calendarMonth.getMonth()
                          ? ""
                          : "calendar-day-outside"
                      } ${dateKey === selectedDate ? "calendar-day-selected" : ""} ${dateClass}`}
                      onClick={() => {
                        setSelectedDate(dateKey);
                        setActiveBookingId(null);
                        setShowCreateBookingForm(false);
                      }}
                    >
                      <span>{date.getDate()}</span>
                      {dateBookings.length > 0 && (
                        <small>
                          {dateBookings.length}{" "}
                          {dateBookings.length === 1 ? "booking" : "bookings"}
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="booking-calendar-legend">
                <span>
                  <i className="legend-new" /> New
                </span>
                <span>
                  <i className="legend-contacted" /> Contacted
                </span>
                <span>
                  <i className="legend-confirmed" /> Confirmed
                </span>
                <span>
                  <i className="legend-cancelled" /> Cancelled
                </span>
              </div>
            </div>

            {selectedDate && (
              <div className="calendar-selected-heading">
                <h2>
                  Bookings for{" "}
                  {new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
                    "en-IN",
                    { day: "numeric", month: "long", year: "numeric" },
                  )}
                </h2>
                <div className="calendar-selected-actions">
                  <span>{selectedBookings.length} bookings</span>
                  <button
                    type="button"
                    className="staff-save-button"
                    onClick={openCreateBookingForm}
                  >
                    Create New Booking
                  </button>
                </div>
              </div>
            )}

            {selectedDate && showCreateBookingForm && (
              <form className="staff-create-booking" onSubmit={createBooking}>
                <h3>Create booking for {selectedDate}</h3>
                <div className="staff-create-booking-grid">
                  <label>
                    Guest name
                    <input
                      required
                      value={newBookingForm.name}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Email
                    <input
                      required
                      type="email"
                      value={newBookingForm.email}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      required
                      value={newBookingForm.phone}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          phone: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Guests
                    <input
                      required
                      type="number"
                      min="1"
                      value={newBookingForm.guests}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          guests: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Start date
                    <input
                      type="date"
                      required
                      value={newBookingForm.startDate}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          startDate: event.target.value,
                          startTime: "12:00",
                          endDate: event.target.value,
                          endTime: "23:59",
                        }))
                      }
                    />
                  </label>
                  <label>
                    Start time
                    <input
                      type="time"
                      required
                      value={newBookingForm.startTime}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          startTime: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    End date
                    <input
                      type="date"
                      required
                      value={newBookingForm.endDate}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          endDate: event.target.value,
                          endTime: "10:00",
                        }))
                      }
                    />
                  </label>
                  <label>
                    End time
                    <input
                      type="time"
                      required
                      value={newBookingForm.endTime}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          endTime: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>

                <div className="editable-space-list">
                  {editableSpaces.map((space) => (
                    <label key={`new-${space.id}`}>
                      <input
                        type="checkbox"
                        checked={newBookingForm.selections.includes(space.id)}
                        onChange={(event) =>
                          toggleNewBookingSelection(
                            space.id,
                            event.target.checked,
                          )
                        }
                      />
                      <span>{space.title}</span>
                    </label>
                  ))}
                </div>

                {newBookingForm.selections.includes("rooms") && (
                  <label className="editable-room-count">
                    Number of rooms
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={newBookingForm.roomCount}
                      onChange={(event) =>
                        setNewBookingForm((current) => ({
                          ...current,
                          roomCount: clampRoomCount(
                            Number(event.target.value || 1),
                          ),
                        }))
                      }
                    />
                  </label>
                )}

                <label className="editable-room-count">
                  <input
                    type="checkbox"
                    checked={newBookingForm.extendedLawn}
                    onChange={(event) => {
                      const hasLawn =
                        newBookingForm.selections.includes("lawn") ||
                        newBookingForm.selections.includes("full-property");
                      setNewBookingForm((current) => ({
                        ...current,
                        extendedLawn: hasLawn ? event.target.checked : false,
                      }));
                    }}
                  />
                  Extended lawn
                </label>

                <label>
                  Notes
                  <textarea
                    rows={2}
                    value={newBookingForm.notes}
                    onChange={(event) =>
                      setNewBookingForm((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                  />
                </label>

                <section className="staff-financial-section">
                  <h3>Other Charges</h3>
                  <div className="charge-add-controls">
                    <select
                      value={selectedCharge[NEW_BOOKING_CHARGES_KEY] || ""}
                      onChange={(event) =>
                        setSelectedCharge((current) => ({
                          ...current,
                          [NEW_BOOKING_CHARGES_KEY]: event.target.value,
                        }))
                      }
                    >
                      <option value="">Add a charge…</option>
                      {extraChargeOptions.map((charge) => (
                        <option key={charge.id} value={charge.id}>
                          {charge.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="staff-save-button"
                      onClick={addNewBookingCharge}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      className="staff-save-button"
                      onClick={addNewBookingCustomCharge}
                    >
                      Add custom charge
                    </button>
                  </div>

                  <div className="extra-charge-grid">
                    {newBookingCharges.map((charge) => {
                      const isOther =
                        charge.id.startsWith("others-") ||
                        charge.id === "others" ||
                        charge.id.startsWith("custom-");

                      return (
                        <div
                          className="bg-white border border-gray-300 p-2 rounded flex grow items-center gap-2 w-full"
                          key={charge.id}
                        >
                          {isOther ? (
                            <div className="w-6/12 flex items-center ">
                              <div className="w-1/12">
                                <button
                                  type="button"
                                  className="charge-remove mr-2"
                                  aria-label={`Remove ${charge.label}`}
                                  onClick={() =>
                                    removeCharge(
                                      NEW_BOOKING_CHARGES_KEY,
                                      charge.id,
                                    )
                                  }
                                >
                                  ×
                                </button>
                              </div>
                              <div className="w-11/12">
                                <input
                                  className="border border-gray-300 p-2 rounded"
                                  aria-label="Other charge item"
                                  placeholder="Item name"
                                  value={
                                    charge.label === "Others"
                                      ? ""
                                      : charge.label
                                  }
                                  onChange={(event) =>
                                    updateCharge(
                                      NEW_BOOKING_CHARGES_KEY,
                                      charge.id,
                                      "label",
                                      event.target.value,
                                    )
                                  }
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="w-6/12 strong">
                              <button
                                type="button"
                                className="charge-remove mr-2"
                                aria-label={`Remove ${charge.label}`}
                                onClick={() =>
                                  removeCharge(
                                    NEW_BOOKING_CHARGES_KEY,
                                    charge.id,
                                  )
                                }
                              >
                                ×
                              </button>
                              <strong>{charge.label}</strong>
                            </div>
                          )}
                          <div className="w-2/12 ">
                            <input
                              className="w-full text-right border border-gray-300 p-2 rounded"
                              type="number"
                              min="0"
                              value={charge.rate}
                              onChange={(event) =>
                                updateCharge(
                                  NEW_BOOKING_CHARGES_KEY,
                                  charge.id,
                                  "rate",
                                  event.target.value,
                                )
                              }
                            />
                          </div>
                          <div className="w-1/12 ">
                            <input
                              className="w-full text-right border border-gray-300 p-2 rounded"
                              type="number"
                              min="0"
                              value={charge.quantity}
                              onChange={(event) =>
                                updateCharge(
                                  NEW_BOOKING_CHARGES_KEY,
                                  charge.id,
                                  "quantity",
                                  event.target.value,
                                )
                              }
                            />
                          </div>
                          <div className="w-2/12 text-right">
                            <strong>
                              ₹
                              {(charge.rate * charge.quantity).toLocaleString(
                                "en-IN",
                              )}
                            </strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="financial-summary-grid">
                    <label>
                      Discount (₹)
                      <input
                        type="number"
                        min="0"
                        value={newBookingForm.discount}
                        onChange={(event) =>
                          setNewBookingForm((current) => ({
                            ...current,
                            discount: normalizeNonNegative(
                              Number(event.target.value || 0),
                            ),
                          }))
                        }
                      />
                    </label>
                    <label>
                      Advance received (₹)
                      <input
                        type="number"
                        min="0"
                        value={newBookingForm.advanceAmount}
                        onChange={(event) =>
                          setNewBookingForm((current) => ({
                            ...current,
                            advanceAmount: normalizeNonNegative(
                              Number(event.target.value || 0),
                            ),
                          }))
                        }
                      />
                    </label>
                    <label>
                      Payment mode
                      <select
                        value={newBookingForm.paymentMode || "cash"}
                        onChange={(event) =>
                          setNewBookingForm((current) => ({
                            ...current,
                            paymentMode: event.target.value as PaymentMode,
                          }))
                        }
                      >
                        <option value="cash">Cash</option>
                        <option value="online">Online</option>
                      </select>
                    </label>
                    <label>
                      UTR number
                      <input
                        value={newBookingForm.utrNumber}
                        placeholder="Required for online"
                        onChange={(event) =>
                          setNewBookingForm((current) => ({
                            ...current,
                            utrNumber: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <div className="financial-totals">
                    <div>
                      <span>Suggested base cost</span>
                      <strong>
                        ₹
                        {Number(
                          newBookingEstimate.baseCost || 0,
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div>
                      <span>Other charges</span>
                      <strong>
                        ₹
                        {Number(
                          newBookingEstimate.extraChargeTotal || 0,
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div>
                      <span>Discount</span>
                      <strong>
                        − ₹
                        {Number(
                          newBookingEstimate.discount || 0,
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div>
                      <span>Final amount</span>
                      <strong>
                        ₹
                        {Number(
                          newBookingEstimate.finalAmount || 0,
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div>
                      <span>Advance received</span>
                      <strong>
                        ₹
                        {Number(
                          newBookingEstimate.advanceAmount || 0,
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div>
                      <span>Balance</span>
                      <strong>
                        ₹
                        {Number(
                          newBookingEstimate.balanceAmount || 0,
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>
                  </div>
                </section>

                <div className="staff-create-booking-actions">
                  <button
                    type="button"
                    className="staff-remove-button"
                    onClick={() => {
                      setShowCreateBookingForm(false);
                      setNewBookingForm(createNewBookingForm(selectedDate));
                      setChargesByBooking((current) => {
                        const next = { ...current };
                        delete next[NEW_BOOKING_CHARGES_KEY];
                        return next;
                      });
                      setSelectedCharge((current) => {
                        const next = { ...current };
                        delete next[NEW_BOOKING_CHARGES_KEY];
                        return next;
                      });
                    }}
                    disabled={creatingBooking}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="staff-save-button"
                    disabled={creatingBooking}
                  >
                    {creatingBooking ? "Creating..." : "Create Booking"}
                  </button>
                </div>
              </form>
            )}

            <div className="booking-list">
              {selectedBookings.map((booking) => {
                const draft = getBookingDraft(booking);
                const charges = chargesByBooking[booking.id] || [];
                const estimate = calculateBookingEstimate({
                  role,
                  draft,
                  defaultSelectionCosts,
                  defaultRoomCost,
                  defaultDormitoryCost,
                  defaultExtendedLawnCost,
                  extraCharges: charges,
                });

                return (
                  <article className="staff-booking" key={booking.id}>
                    <div className="staff-booking-head">
                      <div>
                        <h2>
                          {booking.name}{" "}
                          <span className="text-sm text-muted">
                            ({booking.notes})
                          </span>{" "}
                        </h2>
                        <p>
                          {booking.startDate}{" "}
                          {booking.startDate === booking.endDate
                            ? ""
                            : `to ${booking.endDate}`}
                        </p>
                        <span className="text-sm text-muted">
                          ({booking.guests} for {booking.selections.join(", ")})
                        </span>
                      </div>
                      <div className="flex flex-col gap-2">
                        <span
                          className={`status-pill status-${booking.status}`}
                        >
                          {statusLabels[booking.status] || booking.status}
                        </span>
                        <span
                          onClick={toggleBookingExpanded(booking.id)}
                          className="cursor-pointer"
                        >
                          {activeBookingId === booking.id
                            ? "Hide details"
                            : "View details"}
                        </span>
                      </div>
                    </div>

                    {activeBookingId === booking.id && (
                      <div className="staff-two-columns">
                        <div className="staff-details">
                          <div className="staff-event-range">
                            <label>
                              Start date
                              <input
                                type="date"
                                value={draft.startDate}
                                data-start-date={booking.id}
                                onChange={(event) => {
                                  const newStartDate = event.target.value;
                                  updateBookingDraft(booking, (current) => ({
                                    ...current,
                                    startDate: newStartDate,
                                    startTime: "12:00",
                                    endDate: newStartDate,
                                    endTime: "23:59",
                                    // endDate:
                                    //   current.endDate < newStartDate
                                    //     ? newStartDate
                                    //     : current.endDate,
                                  }));
                                }}
                              />
                            </label>
                            <label>
                              Start time
                              <input
                                type="time"
                                value={draft.startTime}
                                data-start-time={booking.id}
                                onChange={(event) =>
                                  updateBookingDraft(booking, (current) => ({
                                    ...current,
                                    startTime: event.target.value,
                                  }))
                                }
                              />
                            </label>
                            <label>
                              End date
                              <input
                                type="date"
                                value={draft.endDate}
                                data-end-date={booking.id}
                                onChange={(event) =>
                                  updateBookingDraft(booking, (current) => ({
                                    ...current,
                                    endDate: event.target.value,
                                    endTime: "10:00",
                                  }))
                                }
                              />
                            </label>
                            <label>
                              End time
                              <input
                                type="time"
                                value={draft.endTime}
                                data-end-time={booking.id}
                                onChange={(event) =>
                                  updateBookingDraft(booking, (current) => ({
                                    ...current,
                                    endTime: event.target.value,
                                  }))
                                }
                              />
                            </label>
                          </div>
                          <label>
                            Status
                            <select
                              value={draft.status}
                              data-status={booking.id}
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => ({
                                  ...current,
                                  status: event.target.value,
                                }))
                              }
                            >
                              {Object.entries(statusLabels).map(
                                ([value, label]) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>
                          <label>
                            Internal notes
                            <textarea
                              rows={3}
                              value={draft.internalNotes}
                              data-notes={booking.id}
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => ({
                                  ...current,
                                  internalNotes: event.target.value,
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="staff-selections">
                          <h3>Required spaces</h3>
                          {/* <div className="editable-space-list"> */}
                          <div className="flex flex-col gap-2 editable-space-list">
                            {editableSpaces.map((space) => (
                              <label key={space.id}>
                                <input
                                  type="checkbox"
                                  checked={draft.selections.includes(space.id)}
                                  data-space={`${booking.id}:${space.id}`}
                                  onChange={(event) =>
                                    updateBookingDraft(booking, (current) => {
                                      const nextSelections = event.target
                                        .checked
                                        ? normalizeSelections([
                                            ...current.selections,
                                            space.id,
                                          ])
                                        : current.selections.filter(
                                            (selection) =>
                                              selection !== space.id,
                                          );

                                      const hasLawn =
                                        nextSelections.includes("lawn") ||
                                        nextSelections.includes(
                                          "full-property",
                                        );
                                      const nextExtendedLawn = hasLawn
                                        ? current.extendedLawn
                                        : false;

                                      return {
                                        ...current,
                                        selections: nextSelections,
                                        extendedLawn: nextExtendedLawn,
                                      };
                                    })
                                  }
                                />
                                <span>{space.title}</span>
                              </label>
                            ))}
                          </div>
                          {draft.selections.includes("rooms") && (
                            <label className="editable-room-count">
                              Number of rooms
                              <input
                                type="number"
                                min="1"
                                max="8"
                                value={draft.roomCount}
                                data-room-count={booking.id}
                                onChange={(event) =>
                                  updateBookingDraft(booking, (current) => ({
                                    ...current,
                                    roomCount: clampRoomCount(
                                      Number(event.target.value || 1),
                                    ),
                                  }))
                                }
                              />
                            </label>
                          )}
                          <label className="editable-room-count">
                            <input
                              type="checkbox"
                              checked={draft.extendedLawn}
                              data-extended-lawn={booking.id}
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => {
                                  const hasLawn =
                                    current.selections.includes("lawn") ||
                                    current.selections.includes(
                                      "full-property",
                                    );
                                  return {
                                    ...current,
                                    extendedLawn: hasLawn
                                      ? event.target.checked
                                      : false,
                                  };
                                })
                              }
                            />
                            Extended lawn
                          </label>
                          {draft.selections.map((selection) => (
                            <div className="staff-cost-row" key={selection}>
                              <span>
                                {selectionTitles[selection] || selection}
                              </span>
                              {role === "admin" ? (
                                <label>
                                  <span>₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={
                                      draft.selectionCosts[selection] ??
                                      estimate.selectionCosts[selection] ??
                                      0
                                    }
                                    data-cost={`${booking.id}:${selection}`}
                                    onChange={(event) =>
                                      updateBookingDraft(
                                        booking,
                                        (current) => ({
                                          ...current,
                                          selectionCosts: {
                                            ...current.selectionCosts,
                                            [selection]: normalizeNonNegative(
                                              Number(event.target.value || 0),
                                            ),
                                          },
                                        }),
                                      )
                                    }
                                  />
                                </label>
                              ) : (
                                <strong>
                                  ₹
                                  {Number(
                                    estimate.selectionCosts[selection] || 0,
                                  ).toLocaleString("en-IN")}
                                </strong>
                              )}
                            </div>
                          ))}
                          {draft.extendedLawn && (
                            <div className="staff-cost-row">
                              <span>Extended lawn</span>
                              {role === "admin" ? (
                                <label>
                                  <span>₹</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={draft.extendedLawnCost ?? 0}
                                    data-cost={`${booking.id}:extended-lawn`}
                                    onChange={(event) =>
                                      updateBookingDraft(
                                        booking,
                                        (current) => ({
                                          ...current,
                                          extendedLawnCost:
                                            normalizeNonNegative(
                                              Number(event.target.value || 0),
                                            ),
                                        }),
                                      )
                                    }
                                  />
                                </label>
                              ) : (
                                <strong>
                                  ₹
                                  {Number(
                                    estimate.extendedLawnCost || 0,
                                  ).toLocaleString("en-IN")}
                                </strong>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {activeBookingId === booking.id && (
                      <section className="staff-financial-section">
                        <h3>Other Charges</h3>
                        <div className="charge-add-controls">
                          <select
                            value={selectedCharge[booking.id] || ""}
                            onChange={(event) =>
                              setSelectedCharge((current) => ({
                                ...current,
                                [booking.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">Add a charge…</option>
                            {extraChargeOptions.map((charge) => (
                              <option key={charge.id} value={charge.id}>
                                {charge.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="staff-save-button"
                            onClick={() => addCharge(booking)}
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            className="staff-save-button"
                            onClick={() => addCustomCharge(booking)}
                          >
                            Add custom charge
                          </button>
                        </div>
                        <div className="flex justify-between gap-2 w-full border-t pt-2 ">
                          <div className="w-7/12 text-left pl-5">
                            <strong>Item</strong>
                          </div>
                          <div className="w-2/12 text-right pr-5">
                            <strong>Rate</strong>
                          </div>
                          <div className="w-1/12 text-right pr-5">
                            <strong>Qty</strong>
                          </div>
                          <div className="w-2/12 text-right pr-5">
                            <strong>Amount</strong>
                          </div>
                        </div>

                        <div className="extra-charge-grid">
                          {(chargesByBooking[booking.id] || []).map(
                            (charge) => {
                              const isOther =
                                charge.id.startsWith("others-") ||
                                charge.id === "others" ||
                                charge.id.startsWith("custom-");

                              return (
                                <div
                                  className="bg-white border border-gray-300 p-2 rounded flex grow items-center gap-2 w-full"
                                  key={charge.id}
                                >
                                  {isOther ? (
                                    <div className="w-6/12 flex items-center ">
                                      <div className="w-1/12">
                                        <button
                                          type="button"
                                          className="charge-remove mr-2"
                                          aria-label={`Remove ${charge.label}`}
                                          onClick={() =>
                                            removeCharge(booking.id, charge.id)
                                          }
                                        >
                                          ×
                                        </button>
                                      </div>
                                      <div className="w-11/12">
                                        <input
                                          className="border border-gray-300 p-2 rounded"
                                          aria-label="Other charge item"
                                          placeholder="Item name"
                                          value={
                                            charge.label === "Others"
                                              ? ""
                                              : charge.label
                                          }
                                          onChange={(event) =>
                                            updateCharge(
                                              booking.id,
                                              charge.id,
                                              "label",
                                              event.target.value,
                                            )
                                          }
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="w-6/12 strong">
                                      <button
                                        type="button"
                                        className="charge-remove mr-2"
                                        aria-label={`Remove ${charge.label}`}
                                        onClick={() =>
                                          removeCharge(booking.id, charge.id)
                                        }
                                      >
                                        ×
                                      </button>
                                      <strong>{charge.label}</strong>
                                    </div>
                                  )}
                                  <div className="w-2/12 ">
                                    <input
                                      className="w-full text-right border border-gray-300 p-2 rounded"
                                      type="number"
                                      min="0"
                                      value={charge.rate}
                                      onChange={(event) =>
                                        updateCharge(
                                          booking.id,
                                          charge.id,
                                          "rate",
                                          event.target.value,
                                        )
                                      }
                                    />
                                  </div>
                                  <div className="w-1/12 ">
                                    <input
                                      className="w-full text-right border border-gray-300 p-2 rounded"
                                      type="number"
                                      min="0"
                                      value={charge.quantity}
                                      onChange={(event) =>
                                        updateCharge(
                                          booking.id,
                                          charge.id,
                                          "quantity",
                                          event.target.value,
                                        )
                                      }
                                    />
                                  </div>
                                  <div className="w-2/12 text-right">
                                    <strong>
                                      ₹
                                      {(
                                        charge.rate * charge.quantity
                                      ).toLocaleString("en-IN")}
                                    </strong>
                                  </div>
                                </div>
                              );
                            },
                          )}
                        </div>

                        <div className="financial-summary-grid">
                          <label>
                            Discount (₹)
                            <input
                              type="number"
                              min="0"
                              value={draft.discount}
                              data-discount={booking.id}
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => ({
                                  ...current,
                                  discount: normalizeNonNegative(
                                    Number(event.target.value || 0),
                                  ),
                                }))
                              }
                            />
                          </label>
                          <label>
                            Advance received (₹)
                            <input
                              type="number"
                              min="0"
                              value={draft.advanceAmount}
                              data-advance={booking.id}
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => ({
                                  ...current,
                                  advanceAmount: normalizeNonNegative(
                                    Number(event.target.value || 0),
                                  ),
                                }))
                              }
                            />
                          </label>
                          <label>
                            Payment mode
                            <select
                              value={draft.paymentMode || "cash"}
                              data-payment-mode={booking.id}
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => ({
                                  ...current,
                                  paymentMode: event.target
                                    .value as PaymentMode,
                                }))
                              }
                            >
                              <option value="cash">Cash</option>
                              <option value="online">Online</option>
                            </select>
                          </label>
                          <label>
                            UTR number
                            <input
                              value={draft.utrNumber}
                              data-utr={booking.id}
                              placeholder="Required for online"
                              onChange={(event) =>
                                updateBookingDraft(booking, (current) => ({
                                  ...current,
                                  utrNumber: event.target.value,
                                }))
                              }
                            />
                          </label>
                        </div>

                        <div className="financial-totals">
                          <div>
                            <span>Suggested base cost</span>
                            <strong>
                              ₹
                              {Number(estimate.baseCost || 0).toLocaleString(
                                "en-IN",
                              )}
                            </strong>
                          </div>
                          <div>
                            <span>Other charges</span>
                            <strong>
                              ₹
                              {Number(
                                estimate.extraChargeTotal || 0,
                              ).toLocaleString("en-IN")}
                            </strong>
                          </div>
                          <div>
                            <span>Discount</span>
                            <strong>
                              − ₹
                              {Number(estimate.discount || 0).toLocaleString(
                                "en-IN",
                              )}
                            </strong>
                          </div>
                          <div>
                            <span>Final amount</span>
                            <strong>
                              ₹
                              {Number(estimate.finalAmount || 0).toLocaleString(
                                "en-IN",
                              )}
                            </strong>
                          </div>
                          <div>
                            <span>Advance received</span>
                            <strong>
                              ₹
                              {Number(
                                estimate.advanceAmount || 0,
                              ).toLocaleString("en-IN")}
                            </strong>
                          </div>
                          <div>
                            <span>Balance</span>
                            <strong>
                              ₹
                              {Number(
                                estimate.balanceAmount || 0,
                              ).toLocaleString("en-IN")}
                            </strong>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="staff-save-button"
                          onClick={() => saveBooking(booking, draft)}
                        >
                          Save Booking
                        </button>
                      </section>
                    )}
                  </article>
                );
              })}

              {!selectedDate && bookings.length > 0 && (
                <p className="staff-empty">Select a date to view bookings.</p>
              )}
              {selectedDate && selectedBookings.length === 0 && (
                <p className="staff-empty">No bookings on this date.</p>
              )}
              {!bookings.length && (
                <p className="staff-empty">No booking enquiries yet.</p>
              )}
            </div>
          </section>
        ) : activeTab === "pricing" ? (
          <section>
            <div className="staff-section-heading">
              <div>
                <p className="eyebrow">DASHBOARD SETTINGS</p>
                <h1>Suggested pricing</h1>
              </div>
            </div>

            <form className="staff-pricing-form" onSubmit={saveDefaultPricing}>
              <div className="staff-pricing-grid">
                <div>
                  <label>
                    Full property
                    <input
                      name="cost-full-property"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts["full-property"] ?? 0}
                    />
                  </label>
                  <label>
                    Full banquet hall
                    <input
                      name="cost-hall"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts.hall ?? 0}
                    />
                  </label>
                  <label>
                    Half banquet hall
                    <input
                      name="cost-half-hall"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts["half-hall"] ?? 0}
                    />
                  </label>
                  <label>
                    The garden lawn
                    <input
                      name="cost-lawn"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts.lawn ?? 0}
                    />
                  </label>
                </div>
                <div>
                  <label>
                    Extended lawn
                    <input
                      name="cost-extended-lawn"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultExtendedLawnCost ?? 0}
                    />
                  </label>
                  <label>
                    Cost per room
                    <input
                      name="cost-per-room"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultRoomCost ?? 0}
                    />
                  </label>
                  <label>
                    Dormitory cost
                    <input
                      name="cost-dormitory"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultDormitoryCost ?? 0}
                    />
                  </label>
                </div>
              </div>
              <button type="submit" className="staff-save-button">
                Save suggested costs
              </button>
            </form>

            <div className="staff-charge-options">
              <div className="staff-charge-options-head">
                <h2>Other Charges dropdown</h2>
                <button
                  type="button"
                  className="staff-save-button"
                  onClick={addExtraChargeOption}
                >
                  Add charge option
                </button>
              </div>
              {extraChargeOptions.map((option) => (
                <div className="staff-charge-option-row" key={option.id}>
                  <label>
                    Charge name
                    <input
                      type="text"
                      value={option.label}
                      onChange={(event) =>
                        updateExtraChargeOption(
                          option.id,
                          "label",
                          event.target.value,
                        )
                      }
                    />
                  </label>
                  <label>
                    Default rate
                    <input
                      type="number"
                      min="0"
                      value={option.rate}
                      onChange={(event) =>
                        updateExtraChargeOption(
                          option.id,
                          "rate",
                          event.target.value,
                        )
                      }
                    />
                  </label>
                  <label>
                    Default quantity
                    <input
                      type="number"
                      min="0"
                      value={option.quantity}
                      onChange={(event) =>
                        updateExtraChargeOption(
                          option.id,
                          "quantity",
                          event.target.value,
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="staff-remove-button"
                    onClick={() => removeExtraChargeOption(option.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="staff-save-button"
              onClick={saveExtraChargeOptions}
            >
              Save Other Charges catalogue
            </button>
          </section>
        ) : (
          <section>
            <div className="staff-section-heading">
              <div>
                <p className="eyebrow">ROLE MANAGEMENT</p>
                <h1>Team members</h1>
              </div>
              <span>{users.length} staff accounts</span>
            </div>

            <form className="staff-team-form" onSubmit={addTeamMember}>
              <h2>Add team member</h2>
              <div>
                <label>
                  Full name
                  <input name="name" required />
                </label>
                <label>
                  Email address
                  <input name="email" type="email" required />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    required
                  />
                </label>
                <label>
                  Role
                  <select name="role" defaultValue="frontdesk">
                    <option value="frontdesk">Front Desk Officer</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
              </div>
              <button type="submit" className="staff-save-button">
                Add team member
              </button>
            </form>

            <div className="staff-user-list">
              {users.map((user) => (
                <article key={user.id}>
                  <div>
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <span className="status-pill">
                    {user.role === "admin" ? "Admin" : "Front Desk Officer"}
                  </span>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function createDefaultCharges(
  bookingId: string,
  options: ExtraChargeOption[],
): ExtraCharge[] {
  return options.map((option) => ({
    id: `${option.id}-${bookingId}`,
    label: option.label,
    rate: option.rate,
    quantity: option.quantity,
    amount: option.rate * option.quantity,
  }));
}

function createNewBookingForm(date?: string | null): NewBookingForm {
  const bookingDate = date || "";
  return {
    name: "",
    email: "",
    phone: "",
    guests: "100",
    startDate: bookingDate,
    startTime: "12:00",
    endDate: bookingDate,
    endTime: "23:59",
    selections: ["hall"],
    roomCount: 1,
    extendedLawn: false,
    notes: "",
    discount: 0,
    advanceAmount: 0,
    paymentMode: "cash",
    utrNumber: "",
  };
}

function normalizeNonNegative(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

function clampRoomCount(value: number) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(8, Math.floor(value)));
}

function normalizeSelections(selections: string[]) {
  if (selections.includes("full-property")) return ["full-property"];
  return Array.from(new Set(selections));
}

function createBookingDraft(booking: Booking): BookingDraft {
  return {
    status: booking.status,
    internalNotes: booking.internalNotes || "",
    startDate: booking.startDate,
    startTime: booking.startTime,
    endDate: booking.endDate,
    endTime: booking.endTime,
    selections: [...booking.selections],
    roomCount: clampRoomCount(booking.roomCount || 1),
    extendedLawn: booking.extendedLawn,
    selectionCosts: { ...booking.selectionCosts },
    extendedLawnCost:
      typeof booking.extendedLawnCost === "number"
        ? normalizeNonNegative(booking.extendedLawnCost)
        : null,
    discount: normalizeNonNegative(booking.discount),
    advanceAmount: normalizeNonNegative(booking.advanceAmount),
    paymentMode: booking.paymentMode || "cash",
    utrNumber: booking.utrNumber || "",
  };
}

function calculateBillingUnits(startDate: string, endDate: string) {
  if (!startDate || !endDate) return 1;
  if (startDate === endDate) return 1;

  const start = new Date(`${startDate}T00:00:00.000Z`).getTime();
  const end = new Date(`${endDate}T00:00:00.000Z`).getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 1;
  }

  return Math.max(1, Math.round((end - start) / 86400000));
}

function calculateBookingEstimate({
  role,
  draft,
  defaultSelectionCosts,
  defaultRoomCost,
  defaultDormitoryCost,
  defaultExtendedLawnCost,
  extraCharges,
}: {
  role: "admin" | "frontdesk";
  draft: BookingDraft;
  defaultSelectionCosts: Record<string, number>;
  defaultRoomCost: number | null;
  defaultDormitoryCost: number | null;
  defaultExtendedLawnCost: number | null;
  extraCharges: ExtraCharge[];
}): BookingEstimate {
  const selections = normalizeSelections(draft.selections);
  const billingUnits = calculateBillingUnits(draft.startDate, draft.endDate);
  const selectionCosts: Record<string, number> = {};

  if (role === "admin") {
    for (const selection of selections) {
      selectionCosts[selection] = normalizeNonNegative(
        draft.selectionCosts[selection],
      );
    }
  } else {
    for (const selection of selections) {
      if (selection === "rooms") {
        selectionCosts[selection] =
          normalizeNonNegative(defaultRoomCost) *
          clampRoomCount(draft.roomCount) *
          billingUnits;
        continue;
      }

      if (selection === "dormitory") {
        selectionCosts[selection] =
          normalizeNonNegative(defaultDormitoryCost) * billingUnits;
        continue;
      }

      selectionCosts[selection] =
        normalizeNonNegative(defaultSelectionCosts[selection]) * billingUnits;
    }
  }

  const hasLawn =
    selections.includes("lawn") || selections.includes("full-property");
  const extendedLawnCost =
    draft.extendedLawn && hasLawn
      ? role === "admin"
        ? normalizeNonNegative(draft.extendedLawnCost)
        : normalizeNonNegative(defaultExtendedLawnCost) * billingUnits
      : null;

  const baseCost =
    Object.values(selectionCosts).reduce((sum, cost) => sum + cost, 0) +
    (extendedLawnCost || 0);
  const extraChargeTotal = extraCharges.reduce(
    (sum, charge) => sum + normalizeNonNegative(charge.rate * charge.quantity),
    0,
  );
  const discount = normalizeNonNegative(draft.discount);
  const advanceAmount = normalizeNonNegative(draft.advanceAmount);
  const finalAmount = Math.max(0, baseCost + extraChargeTotal - discount);
  const balanceAmount = Math.max(0, finalAmount - advanceAmount);

  return {
    selectionCosts,
    baseCost,
    extraChargeTotal,
    discount,
    advanceAmount,
    finalAmount,
    balanceAmount,
    extendedLawnCost,
  };
}
