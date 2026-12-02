import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import getMongoClientPromise from "@/lib/mongodb";
import { requireStaffRole } from "@/lib/auth";

const allowedStatuses = new Set(["new", "contacted", "confirmed", "cancelled"]);
const allowedSelections = new Set([
  "full-property",
  "rooms",
  "dormitory",
  "hall",
  "half-hall",
  "lawn",
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireStaffRole(["admin", "frontdesk"]);
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in to continue." },
      { status: 401 },
    );
  }

  let body: {
    status?: unknown;
    internalNotes?: unknown;
    selectionCosts?: unknown;
    extendedLawnCost?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid booking." }, { status: 400 });
  }

  const update: Record<string, unknown> = {};

  if (typeof body.status === "string" && allowedStatuses.has(body.status)) {
    update.status = body.status;
  } else if (body.status !== undefined) {
    return NextResponse.json(
      { error: "Invalid booking status." },
      { status: 400 },
    );
  }

  if (typeof body.internalNotes === "string") {
    if (body.internalNotes.length > 2000) {
      return NextResponse.json(
        { error: "Internal notes are too long." },
        { status: 400 },
      );
    }
    update.internalNotes = body.internalNotes.trim();
  } else if (body.internalNotes !== undefined) {
    return NextResponse.json(
      { error: "Invalid internal notes." },
      { status: 400 },
    );
  }

  if (
    session.role === "admin" &&
    (body.selectionCosts !== undefined || body.extendedLawnCost !== undefined)
  ) {
    if (
      typeof body.selectionCosts !== "object" ||
      body.selectionCosts === null ||
      Array.isArray(body.selectionCosts)
    ) {
      return NextResponse.json(
        { error: "Invalid selection costs." },
        { status: 400 },
      );
    }

    const rawCosts = body.selectionCosts as Record<string, unknown>;
    const selectionCosts: Record<string, number> = {};

    for (const [selection, value] of Object.entries(rawCosts)) {
      if (!allowedSelections.has(selection)) {
        return NextResponse.json(
          { error: "Invalid selected space." },
          { status: 400 },
        );
      }
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100000000
      ) {
        return NextResponse.json(
          { error: "Costs must be valid positive amounts." },
          { status: 400 },
        );
      }
      selectionCosts[selection] = value;
    }

    let extendedLawnCost: number | null = null;
    if (body.extendedLawnCost !== null && body.extendedLawnCost !== undefined) {
      if (
        typeof body.extendedLawnCost !== "number" ||
        !Number.isFinite(body.extendedLawnCost) ||
        body.extendedLawnCost < 0 ||
        body.extendedLawnCost > 100000000
      ) {
        return NextResponse.json(
          { error: "Invalid extended lawn cost." },
          { status: 400 },
        );
      }
      extendedLawnCost = body.extendedLawnCost;
    }

    const totalCost =
      Object.values(selectionCosts).reduce((sum, cost) => sum + cost, 0) +
      (extendedLawnCost ?? 0);

    update.selectionCosts = selectionCosts;
    update.extendedLawnCost = extendedLawnCost;
    update.totalCost = totalCost;
    update.pricingUpdatedAt = new Date();
  } else if (
    session.role !== "admin" &&
    (body.selectionCosts !== undefined || body.extendedLawnCost !== undefined)
  ) {
    return NextResponse.json(
      { error: "Only administrators can change costs." },
      { status: 403 },
    );
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json(
      { error: "No valid changes supplied." },
      { status: 400 },
    );
  }

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const result = await database
      .collection("booking_requests")
      .updateOne({ _id: new ObjectId(id) }, { $set: update });

    if (!result.matchedCount) {
      return NextResponse.json(
        { error: "Booking not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Unable to update booking:", error);
    return NextResponse.json(
      { error: "Unable to update this booking." },
      { status: 500 },
    );
  }
}
