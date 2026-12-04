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
  const [selectedCharge, setSelectedCharge] = useState<Record<string, string>>(
    {},
  );
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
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

  async function saveDetails(booking: Booking) {
    const statusElement = document.querySelector<HTMLSelectElement>(
      `[data-status="${booking.id}"]`,
    );
    const notesElement = document.querySelector<HTMLTextAreaElement>(
      `[data-notes="${booking.id}"]`,
    );
    const startDateElement = document.querySelector<HTMLInputElement>(
      `[data-start-date="${booking.id}"]`,
    );
    const startTimeElement = document.querySelector<HTMLInputElement>(
      `[data-start-time="${booking.id}"]`,
    );
    const endDateElement = document.querySelector<HTMLInputElement>(
      `[data-end-date="${booking.id}"]`,
    );
    const endTimeElement = document.querySelector<HTMLInputElement>(
      `[data-end-time="${booking.id}"]`,
    );

    try {
      await updateBooking(booking.id, {
        status: statusElement?.value,
        internalNotes: notesElement?.value,
        startDate: startDateElement?.value,
        startTime: startTimeElement?.value,
        endDate: endDateElement?.value,
        endTime: endTimeElement?.value,
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save changes.",
      );
    }
  }

  async function savePricing(booking: Booking) {
    const selectionCosts: Record<string, number> = {};
    booking.selections.forEach((selection) => {
      const input = document.querySelector<HTMLInputElement>(
        `[data-cost="${booking.id}:${selection}"]`,
      );
      selectionCosts[selection] = Number(input?.value || 0);
    });

    const lawnInput = document.querySelector<HTMLInputElement>(
      `[data-cost="${booking.id}:extended-lawn"]`,
    );

    try {
      await updateBooking(booking.id, {
        selectionCosts,
        extendedLawnCost:
          booking.extendedLawn && lawnInput
            ? Number(lawnInput.value || 0)
            : null,
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save pricing.",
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

  async function saveFinancialDetails(booking: Booking) {
    const extraCharges = (chargesByBooking[booking.id] || []).map((charge) => ({
      ...charge,
      amount: charge.rate * charge.quantity,
    }));

    const discountInput = document.querySelector<HTMLInputElement>(
      `[data-discount="${booking.id}"]`,
    );
    const advanceInput = document.querySelector<HTMLInputElement>(
      `[data-advance="${booking.id}"]`,
    );
    const paymentInput = document.querySelector<HTMLSelectElement>(
      `[data-payment-mode="${booking.id}"]`,
    );
    const utrInput = document.querySelector<HTMLInputElement>(
      `[data-utr="${booking.id}"]`,
    );

    try {
      await updateBooking(booking.id, {
        extraCharges,
        discount: Number(discountInput?.value || 0),
        advanceAmount: Number(advanceInput?.value || 0),
        paymentMode: paymentInput?.value || null,
        utrNumber: utrInput?.value || "",
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save charges and payment.",
      );
    }
  }

  async function saveRequestedSpaces(booking: Booking) {
    const selections: string[] = [];

    for (const selection of [
      "full-property",
      "rooms",
      "dormitory",
      "hall",
      "half-hall",
      "lawn",
    ]) {
      const checkbox = document.querySelector<HTMLInputElement>(
        `[data-space="${booking.id}:${selection}"]`,
      );
      if (checkbox?.checked) selections.push(selection);
    }

    if (selections.includes("full-property")) {
      selections.splice(0, selections.length, "full-property");
    }

    const roomInput = document.querySelector<HTMLInputElement>(
      `[data-room-count="${booking.id}"]`,
    );
    const lawnInput = document.querySelector<HTMLInputElement>(
      `[data-extended-lawn="${booking.id}"]`,
    );

    try {
      await updateBooking(booking.id, {
        selections,
        roomCount: selections.includes("rooms")
          ? Math.max(1, Math.min(8, Number(roomInput?.value || 1)))
          : 0,
        extendedLawn: Boolean(lawnInput?.checked),
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to update requested spaces.",
      );
    }
  }

  function addCharge(booking: Booking) {
    const type = selectedCharge[booking.id];
    if (!type) return;

    const option = extraChargeOptions.find((item) => item.id === type);
    if (!option) return;

    const uniqueId =
      typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const charge: ExtraCharge = {
      id: `${option.id}-${uniqueId}`,
      label: option.label,
      rate: option.rate,
      quantity: option.quantity,
      amount: option.rate * option.quantity,
    };

    setChargesByBooking((current) => ({
      ...current,
      [booking.id]: [...(current[booking.id] || []), charge],
    }));
  }

  function addCustomCharge(booking: Booking) {
    const uniqueId =
      typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    setChargesByBooking((current) => ({
      ...current,
      [booking.id]: [
        ...(current[booking.id] || []),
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

  function changeCalendarMonth(offset: number) {
    setCalendarMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1),
    );
    setSelectedDate(null);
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
                <span>{selectedBookings.length} bookings</span>
              </div>
            )}

            <div className="booking-list">
              {selectedBookings.map((booking) => (
                <article className="staff-booking" key={booking.id}>
                  <div className="staff-booking-head">
                    <div>
                      <h2>{booking.name}</h2>
                      <p>
                        {booking.email} · {booking.phone}
                      </p>
                    </div>
                    <span className={`status-pill status-${booking.status}`}>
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
                  {activeBookingId === booking.id && (
                    <div className="staff-booking-grid">
                      <div>
                        <span>Event schedule</span>
                        <strong>
                          {booking.startDate || booking.eventDate} ·{" "}
                          {booking.startTime || "12:00"}
                          <br />
                          to {booking.endDate || booking.eventDate} ·{" "}
                          {booking.endTime || "23:59"}
                        </strong>
                      </div>
                      <div>
                        <span>Guests</span>
                        <strong>{booking.guests}</strong>
                      </div>
                      <div>
                        <span>Submitted</span>
                        <strong>
                          {new Date(booking.createdAt).toLocaleDateString(
                            "en-IN",
                          )}
                        </strong>
                      </div>
                      <div>
                        <span>Private total</span>
                        <strong>
                          ₹
                          {Number(booking.totalCost || 0).toLocaleString(
                            "en-IN",
                          )}
                        </strong>
                      </div>
                    </div>
                  )}
                  {activeBookingId === booking.id && (
                    <div className="staff-two-columns">
                      <div className="staff-selections">
                        <h3>Requested spaces</h3>
                        <div className="editable-space-list">
                          {editableSpaces.map((space) => (
                            <label key={space.id}>
                              <input
                                type="checkbox"
                                defaultChecked={booking.selections.includes(
                                  space.id,
                                )}
                                data-space={`${booking.id}:${space.id}`}
                              />
                              <span>{space.title}</span>
                            </label>
                          ))}
                        </div>
                        {booking.selections.includes("rooms") && (
                          <label className="editable-room-count">
                            Number of rooms
                            <input
                              type="number"
                              min="1"
                              max="8"
                              defaultValue={booking.roomCount || 1}
                              data-room-count={booking.id}
                            />
                          </label>
                        )}
                        <label className="editable-room-count">
                          <input
                            type="checkbox"
                            defaultChecked={booking.extendedLawn}
                            data-extended-lawn={booking.id}
                          />
                          Extended lawn
                        </label>
                        <button
                          type="button"
                          className="staff-save-button"
                          onClick={() => saveRequestedSpaces(booking)}
                        >
                          Save requested spaces
                        </button>
                        {booking.selections.map((selection) => (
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
                                  defaultValue={
                                    booking.selectionCosts[selection] ?? 0
                                  }
                                  data-cost={`${booking.id}:${selection}`}
                                />
                              </label>
                            ) : (
                              <strong>
                                ₹
                                {Number(
                                  booking.selectionCosts[selection] || 0,
                                ).toLocaleString("en-IN")}
                              </strong>
                            )}
                          </div>
                        ))}
                        {booking.extendedLawn && (
                          <div className="staff-cost-row">
                            <span>Extended lawn</span>
                            {role === "admin" ? (
                              <label>
                                <span>₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  defaultValue={booking.extendedLawnCost ?? 0}
                                  data-cost={`${booking.id}:extended-lawn`}
                                />
                              </label>
                            ) : (
                              <strong>
                                ₹
                                {Number(
                                  booking.extendedLawnCost || 0,
                                ).toLocaleString("en-IN")}
                              </strong>
                            )}
                          </div>
                        )}
                        {role === "admin" && (
                          <button
                            type="button"
                            className="staff-save-button"
                            onClick={() => savePricing(booking)}
                          >
                            Save private costs
                          </button>
                        )}
                      </div>

                      <div className="staff-details">
                        <h3>Customer notes</h3>
                        <p>{booking.notes || "No additional notes."}</p>
                        <div className="staff-event-range">
                          <label>
                            Start date
                            <input
                              type="date"
                              defaultValue={booking.startDate}
                              data-start-date={booking.id}
                            />
                          </label>
                          <label>
                            Start time
                            <input
                              type="time"
                              defaultValue={booking.startTime}
                              data-start-time={booking.id}
                            />
                          </label>
                          <label>
                            End date
                            <input
                              type="date"
                              defaultValue={booking.endDate}
                              data-end-date={booking.id}
                            />
                          </label>
                          <label>
                            End time
                            <input
                              type="time"
                              defaultValue={booking.endTime}
                              data-end-time={booking.id}
                            />
                          </label>
                        </div>
                        <label>
                          Status
                          <select
                            defaultValue={booking.status}
                            data-status={booking.id}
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
                            defaultValue={booking.internalNotes}
                            data-notes={booking.id}
                          />
                        </label>
                        <button
                          type="button"
                          className="staff-save-button"
                          onClick={() => saveDetails(booking)}
                        >
                          Save status & notes
                        </button>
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
                        {(chargesByBooking[booking.id] || []).map((charge) => {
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
                        })}
                      </div>

                      <div className="financial-summary-grid">
                        <label>
                          Discount (₹)
                          <input
                            type="number"
                            min="0"
                            defaultValue={booking.discount ?? 0}
                            data-discount={booking.id}
                          />
                        </label>
                        <label>
                          Advance received (₹)
                          <input
                            type="number"
                            min="0"
                            defaultValue={booking.advanceAmount ?? 0}
                            data-advance={booking.id}
                          />
                        </label>
                        <label>
                          Payment mode
                          <select
                            defaultValue={booking.paymentMode || "cash"}
                            data-payment-mode={booking.id}
                          >
                            <option value="cash">Cash</option>
                            <option value="online">Online</option>
                          </select>
                        </label>
                        <label>
                          UTR number
                          <input
                            defaultValue={booking.utrNumber || ""}
                            data-utr={booking.id}
                            placeholder="Required for online"
                          />
                        </label>
                      </div>

                      <div className="financial-totals">
                        <div>
                          <span>Suggested base cost</span>
                          <strong>
                            ₹
                            {Number(booking.totalCost || 0).toLocaleString(
                              "en-IN",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Other charges</span>
                          <strong>
                            ₹
                            {Number(
                              booking.extraChargeTotal || 0,
                            ).toLocaleString("en-IN")}
                          </strong>
                        </div>
                        <div>
                          <span>Discount</span>
                          <strong>
                            − ₹
                            {Number(booking.discount || 0).toLocaleString(
                              "en-IN",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Final amount</span>
                          <strong>
                            ₹
                            {Number(booking.finalAmount || 0).toLocaleString(
                              "en-IN",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Advance received</span>
                          <strong>
                            ₹
                            {Number(booking.advanceAmount || 0).toLocaleString(
                              "en-IN",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Balance</span>
                          <strong>
                            ₹
                            {Number(booking.balanceAmount || 0).toLocaleString(
                              "en-IN",
                            )}
                          </strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="staff-save-button"
                        onClick={() => saveFinancialDetails(booking)}
                      >
                        Save charges & payment
                      </button>
                    </section>
                  )}
                </article>
              ))}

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
