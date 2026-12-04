import { NextResponse } from "next/server";
import getMongoClientPromise from "@/lib/mongodb";
import { requireStaffRole } from "@/lib/auth";

const allowedSelections = new Set([
  "full-property",
  "rooms",
  "dormitory",
  "hall",
  "half-hall",
  "lawn",
]);

type NewExtraCharge = {
  id: string;
  label: string;
  rate: number;
  quantity: number;
  amount: number;
};

type NewBookingRequest = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  eventDate?: unknown;
  startDate?: unknown;
  startTime?: unknown;
  endDate?: unknown;
  endTime?: unknown;
  guests?: unknown;
  selections?: unknown;
  roomCount?: unknown;
  extendedLawn?: unknown;
  notes?: unknown;
  extraCharges?: unknown;
  discount?: unknown;
  advanceAmount?: unknown;
  paymentMode?: unknown;
  utrNumber?: unknown;
};

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export async function GET() {
  const session = await requireStaffRole(["admin", "frontdesk"]);
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in to continue." },
      { status: 401 },
    );
  }

  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const records = await database
      .collection("booking_requests")
      .find({})
      .sort({ createdAt: -1 })
      .limit(250)
      .toArray();

    return NextResponse.json({
      role: session.role,
      bookings: records.map((record) => ({
        id: record._id.toString(),
        name: record.name,
        email: record.email,
        phone: record.phone,
        eventDate: record.eventDate,
        startDate: record.startDate || record.eventDate,
        startTime: record.startTime || "12:00",
        endDate: record.endDate || record.eventDate,
        endTime:
          record.endTime ||
          (record.endDate &&
          record.endDate !== (record.startDate || record.eventDate)
            ? "10:00"
            : "23:59"),
        guests: record.guests,
        selections: record.selections,
        roomCount: record.roomCount ?? 0,
        extendedLawn: record.extendedLawn,
        extraCharges: record.extraCharges || [],
        extraChargeTotal: record.extraChargeTotal ?? 0,
        discount: record.discount ?? 0,
        advanceAmount: record.advanceAmount ?? 0,
        paymentMode: record.paymentMode ?? null,
        utrNumber: record.utrNumber ?? "",
        finalAmount: record.finalAmount ?? record.totalCost ?? 0,
        balanceAmount: record.balanceAmount ?? 0,
        notes: record.notes,
        status: record.status,
        selectionCosts: record.selectionCosts || {},
        extendedLawnCost: record.extendedLawnCost ?? null,
        totalCost: record.totalCost ?? null,
        internalNotes: record.internalNotes || "",
        pricingUpdatedAt: record.pricingUpdatedAt,
        createdAt: record.createdAt,
        billingUnits: record.billingUnits ?? 1,
        defaultChargesInitialized: record.defaultChargesInitialized === true,
      })),
    });
  } catch (error) {
    console.error("Unable to load bookings:", error);
    return NextResponse.json(
      { error: "Unable to load booking enquiries." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await requireStaffRole(["admin", "frontdesk"]);
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in to continue." },
      { status: 401 },
    );
  }

  let body: NewBookingRequest;

  try {
    body = (await request.json()) as NewBookingRequest;
  } catch {
    return NextResponse.json(
      { error: "Please submit a valid booking request." },
      { status: 400 },
    );
  }

  const {
    name,
    email,
    phone,
    eventDate,
    startDate,
    startTime,
    endDate,
    endTime,
    guests,
    selections,
    roomCount,
    extendedLawn,
    notes,
    extraCharges,
    discount,
    advanceAmount,
    paymentMode,
    utrNumber,
  } = body;

  if (
    !isString(name) ||
    !isString(email) ||
    !isString(phone) ||
    !isString(guests) ||
    !Array.isArray(selections) ||
    !selections.every((selection): selection is string => isString(selection))
  ) {
    return NextResponse.json(
      { error: "Please complete all required booking details." },
      { status: 400 },
    );
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();
  const cleanNotes = isString(notes) ? notes.trim() : "";
  const guestCount = Number(guests);

  const cleanStartDate = isString(startDate)
    ? startDate
    : isString(eventDate)
      ? eventDate
      : "";
  const cleanStartTime = isString(startTime) ? startTime : "12:00";
  const cleanEndDate = isString(endDate) ? endDate : cleanStartDate;
  const cleanEndTime = isString(endTime)
    ? endTime
    : cleanEndDate === cleanStartDate
      ? "23:59"
      : "10:00";

  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const validDate = (value: string) => {
    if (!datePattern.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  };
  const validStartDate = validDate(cleanStartDate);
  const validEndDate = validDate(cleanEndDate);
  const validStartTime = timePattern.test(cleanStartTime);
  const validEndTime = timePattern.test(cleanEndTime);
  const startMillis =
    validStartDate && validStartTime
      ? new Date(`${cleanStartDate}T${cleanStartTime}:00.000Z`).getTime()
      : NaN;
  const endMillis =
    validEndDate && validEndTime
      ? new Date(`${cleanEndDate}T${cleanEndTime}:00.000Z`).getTime()
      : NaN;
  const validEventRange =
    Number.isFinite(startMillis) &&
    Number.isFinite(endMillis) &&
    endMillis > startMillis;

  const billingUnits = validEventRange
    ? cleanEndDate === cleanStartDate
      ? 1
      : Math.max(
          1,
          Math.round(
            (new Date(`${cleanEndDate}T00:00:00.000Z`).getTime() -
              new Date(`${cleanStartDate}T00:00:00.000Z`).getTime()) /
              86400000,
          ),
        )
    : 0;

  const validSelections =
    selections.length > 0 &&
    selections.every((selection) => allowedSelections.has(selection)) &&
    new Set(selections).size === selections.length &&
    (!selections.includes("full-property") || selections.length === 1);
  const hasLawn =
    selections.includes("lawn") || selections.includes("full-property");

  const selectionList = Array.isArray(selections)
    ? selections.filter(
        (selection): selection is string => typeof selection === "string",
      )
    : [];
  const parsedRoomCount =
    typeof roomCount === "number" ? roomCount : Number(roomCount);
  const wantsRooms = selectionList.includes("rooms");
  const validRoomCount =
    (wantsRooms &&
      Number.isInteger(parsedRoomCount) &&
      parsedRoomCount >= 1 &&
      parsedRoomCount <= 8) ||
    (!wantsRooms && (roomCount === 0 || roomCount === undefined));

  const parsedDiscount =
    typeof discount === "number" ? discount : Number(discount ?? 0);
  const parsedAdvance =
    typeof advanceAmount === "number"
      ? advanceAmount
      : Number(advanceAmount ?? 0);
  const parsedUtr = isString(utrNumber) ? utrNumber.trim() : "";

  if (
    cleanName.length < 2 ||
    cleanName.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
    cleanEmail.length > 254 ||
    cleanPhone.length < 7 ||
    cleanPhone.length > 30 ||
    !validStartDate ||
    !validStartTime ||
    !validEndDate ||
    !validEndTime ||
    !validEventRange ||
    !Number.isInteger(guestCount) ||
    guestCount < 1 ||
    guestCount > 10000 ||
    !validSelections ||
    typeof extendedLawn !== "boolean" ||
    (extendedLawn && !hasLawn) ||
    cleanNotes.length > 2000 ||
    !validRoomCount ||
    !Number.isFinite(parsedDiscount) ||
    parsedDiscount < 0 ||
    parsedDiscount > 100000000 ||
    !Number.isFinite(parsedAdvance) ||
    parsedAdvance < 0 ||
    parsedAdvance > 100000000 ||
    (paymentMode !== undefined &&
      paymentMode !== "cash" &&
      paymentMode !== "online") ||
    parsedUtr.length > 100
  ) {
    return NextResponse.json(
      {
        error: "Please check your details and selected spaces, then try again.",
      },
      { status: 400 },
    );
  }

  const parsedExtraCharges: NewExtraCharge[] = [];
  if (extraCharges !== undefined) {
    if (!Array.isArray(extraCharges) || extraCharges.length > 50) {
      return NextResponse.json(
        { error: "Invalid extra charges." },
        { status: 400 },
      );
    }

    for (const rawCharge of extraCharges) {
      if (typeof rawCharge !== "object" || rawCharge === null) {
        return NextResponse.json(
          { error: "Invalid extra charge." },
          { status: 400 },
        );
      }

      const charge = rawCharge as Record<string, unknown>;
      const label = typeof charge.label === "string" ? charge.label.trim() : "";
      const rate =
        typeof charge.rate === "number" ? charge.rate : Number(charge.rate);
      const quantity =
        typeof charge.quantity === "number"
          ? charge.quantity
          : Number(charge.quantity);

      if (
        !label ||
        label.length > 100 ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        rate > 100000000 ||
        !Number.isFinite(quantity) ||
        quantity < 0 ||
        quantity > 100000
      ) {
        return NextResponse.json(
          { error: "Check extra charge names, rates, and quantities." },
          { status: 400 },
        );
      }

      parsedExtraCharges.push({
        id:
          typeof charge.id === "string" && charge.id
            ? charge.id
            : `charge-${parsedExtraCharges.length + 1}`,
        label,
        rate,
        quantity,
        amount: rate * quantity,
      });
    }
  }

  try {
    if (!process.env.MONGODB_URI) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 },
      );
    }

    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const pricing = await database
      .collection("pricing_settings")
      .findOne({ key: "booking_defaults" });

    const configuredCosts =
      pricing?.selectionCosts && typeof pricing.selectionCosts === "object"
        ? (pricing.selectionCosts as Record<string, unknown>)
        : {};
    const selectionCosts: Record<string, number> = {};

    for (const selection of selections) {
      const configuredCost = configuredCosts[selection];
      const unitCost =
        typeof configuredCost === "number" && Number.isFinite(configuredCost)
          ? configuredCost
          : 0;
      selectionCosts[selection] = unitCost * billingUnits;
    }

    const configuredExtendedLawnCost =
      typeof pricing?.extendedLawnCost === "number" &&
      Number.isFinite(pricing.extendedLawnCost)
        ? pricing.extendedLawnCost
        : null;

    const roomCostPerRoom =
      typeof pricing?.roomCostPerRoom === "number" &&
      Number.isFinite(pricing.roomCostPerRoom)
        ? pricing.roomCostPerRoom
        : 0;
    const dormitoryCost =
      typeof pricing?.dormitoryCost === "number" &&
      Number.isFinite(pricing.dormitoryCost)
        ? pricing.dormitoryCost
        : 0;

    if (wantsRooms) {
      selectionCosts.rooms = roomCostPerRoom * parsedRoomCount * billingUnits;
    }
    if (selections.includes("dormitory")) {
      selectionCosts.dormitory = dormitoryCost * billingUnits;
    }

    const effectiveExtendedLawn = hasLawn ? extendedLawn : false;
    const extendedLawnCost =
      effectiveExtendedLawn && configuredExtendedLawnCost !== null
        ? configuredExtendedLawnCost * billingUnits
        : null;
    const totalCost =
      Object.values(selectionCosts).reduce((sum, cost) => sum + cost, 0) +
      (extendedLawnCost ?? 0);

    const extraChargeTotal = parsedExtraCharges.reduce(
      (sum, charge) => sum + charge.amount,
      0,
    );
    const finalAmount = Math.max(
      0,
      totalCost + extraChargeTotal - parsedDiscount,
    );
    const balanceAmount = Math.max(0, finalAmount - parsedAdvance);
    const mode =
      paymentMode === "cash" || paymentMode === "online" ? paymentMode : null;

    const result = await database.collection("booking_requests").insertOne({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      eventDate: cleanStartDate,
      startDate: cleanStartDate,
      startTime: cleanStartTime,
      endDate: cleanEndDate,
      endTime: cleanEndTime,
      billingUnits,
      guests: guestCount,
      selections,
      roomCount: wantsRooms ? parsedRoomCount : 0,
      extendedLawn: effectiveExtendedLawn,
      notes: cleanNotes,
      status: "contacted",
      selectionCosts,
      extendedLawnCost,
      totalCost,
      extraCharges: parsedExtraCharges,
      extraChargeTotal,
      discount: parsedDiscount,
      advanceAmount: parsedAdvance,
      paymentMode: mode,
      utrNumber: mode === "online" ? parsedUtr : "",
      finalAmount,
      balanceAmount,
      internalNotes: "",
      pricingUpdatedAt: null,
      createdAt: new Date(),
    });

    return NextResponse.json(
      { success: true, id: result.insertedId.toString() },
      { status: 201 },
    );
  } catch (error) {
    console.error("Unable to create staff booking:", error);
    return NextResponse.json(
      { error: "Unable to create booking." },
      { status: 500 },
    );
  }
}
