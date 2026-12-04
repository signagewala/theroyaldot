import { NextResponse } from "next/server";
import getMongoClientPromise from "@/lib/mongodb";

const allowedSelections = new Set([
  "full-property",
  "rooms",
  "dormitory",
  "hall",
  "half-hall",
  "lawn",
]);

type BookingRequest = {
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
  clientRequestId?: unknown;
};

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export async function POST(request: Request) {
  let body: BookingRequest;

  try {
    body = (await request.json()) as BookingRequest;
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
    clientRequestId,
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
    !validRoomCount
  ) {
    return NextResponse.json(
      {
        error: "Please check your details and selected spaces, then try again.",
      },
      { status: 400 },
    );
  }

  try {
    if (!process.env.MONGODB_URI) {
      return NextResponse.json(
        {
          error:
            "Booking enquiries are temporarily unavailable. Please try again later.",
        },
        { status: 503 },
      );
    }
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    // Lets the offline app retry a create without duplicating the enquiry.
    const requestKey =
      isString(clientRequestId) && clientRequestId.length <= 100
        ? clientRequestId
        : null;
    if (requestKey) {
      const existing = await database
        .collection("booking_requests")
        .findOne({ clientRequestId: requestKey }, { projection: { _id: 1 } });
      if (existing) {
        return NextResponse.json(
          { success: true, id: existing._id.toString() },
          { status: 200 },
        );
      }
    }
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

    const extendedLawnCost =
      extendedLawn && configuredExtendedLawnCost !== null
        ? configuredExtendedLawnCost * billingUnits
        : null;
    const totalCost =
      Object.values(selectionCosts).reduce((sum, cost) => sum + cost, 0) +
      (extendedLawnCost ?? 0);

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
      extendedLawn,
      notes: cleanNotes,
      status: "new",
      selectionCosts,
      extendedLawnCost,
      totalCost,
      extraCharges: [],
      discount: 0,
      advanceAmount: 0,
      paymentMode: null,
      utrNumber: "",
      finalAmount: totalCost,
      balanceAmount: totalCost,
      internalNotes: "",
      pricingUpdatedAt: null,
      createdAt: new Date(),
      ...(requestKey ? { clientRequestId: requestKey } : {}),
    });

    return NextResponse.json(
      { success: true, id: result.insertedId.toString() },
      { status: 201 },
    );
  } catch (error) {
    console.error("Unable to save booking request:", error);
    return NextResponse.json(
      {
        error:
          "We couldn't save your enquiry just now. Please try again later.",
      },
      { status: 500 },
    );
  }
}
