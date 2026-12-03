import { NextResponse } from "next/server";
import getMongoClientPromise from "@/lib/mongodb";
import { requireStaffRole } from "@/lib/auth";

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
