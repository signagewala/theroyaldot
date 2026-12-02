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
  guests?: unknown;
  selections?: unknown;
  roomCount?: unknown;
  extendedLawn?: unknown;
  notes?: unknown;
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
    guests,
    selections,
    roomCount,
    extendedLawn,
    notes,
  } = body;

  if (
    !isString(name) ||
    !isString(email) ||
    !isString(phone) ||
    !isString(eventDate) ||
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
  const parsedEventDate = new Date(`${eventDate}T00:00:00.000Z`);
  const validEventDate =
    /^\d{4}-\d{2}-\d{2}$/.test(eventDate) &&
    !Number.isNaN(parsedEventDate.getTime()) &&
    parsedEventDate.toISOString().slice(0, 10) === eventDate;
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
    !validEventDate ||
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
      selectionCosts[selection] =
        typeof configuredCost === "number" && Number.isFinite(configuredCost)
          ? configuredCost
          : 0;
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
      selectionCosts.rooms = roomCostPerRoom * parsedRoomCount;
    }
    if (selections.includes("dormitory")) {
      selectionCosts.dormitory = dormitoryCost;
    }

    const extendedLawnCost = extendedLawn ? configuredExtendedLawnCost : null;
    const totalCost =
      Object.values(selectionCosts).reduce((sum, cost) => sum + cost, 0) +
      (extendedLawnCost ?? 0);

    const result = await database.collection("booking_requests").insertOne({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      eventDate,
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
