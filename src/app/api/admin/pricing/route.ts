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

export async function GET() {
  const session = await requireStaffRole(["admin", "frontdesk"]);
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in to continue." },
      { status: 401 },
    );
  }

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const record = await database
      .collection("pricing_settings")
      .findOne({ key: "booking_defaults" });

    return NextResponse.json({
      role: session.role,
      selectionCosts: record?.selectionCosts || {},
      roomCostPerRoom: record?.roomCostPerRoom ?? null,
      dormitoryCost: record?.dormitoryCost ?? null,
      extendedLawnCost: record?.extendedLawnCost ?? null,
    });
  } catch (error) {
    console.error("Unable to load pricing settings:", error);
    return NextResponse.json(
      { error: "Unable to load suggested costs." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const session = await requireStaffRole(["admin"]);
  if (!session) {
    return NextResponse.json(
      { error: "Only administrators can change suggested costs." },
      { status: 403 },
    );
  }

  let body: {
    selectionCosts?: unknown;
    roomCostPerRoom?: unknown;
    dormitoryCost?: unknown;
    extendedLawnCost?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid pricing settings." },
      { status: 400 },
    );
  }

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

  let roomCostPerRoom: number | null = null;
  if (body.roomCostPerRoom !== null && body.roomCostPerRoom !== undefined) {
    if (
      typeof body.roomCostPerRoom !== "number" ||
      !Number.isFinite(body.roomCostPerRoom) ||
      body.roomCostPerRoom < 0 ||
      body.roomCostPerRoom > 100000000
    ) {
      return NextResponse.json(
        { error: "Invalid room cost per room." },
        { status: 400 },
      );
    }
    roomCostPerRoom = body.roomCostPerRoom;
  }

  let dormitoryCost: number | null = null;
  if (body.dormitoryCost !== null && body.dormitoryCost !== undefined) {
    if (
      typeof body.dormitoryCost !== "number" ||
      !Number.isFinite(body.dormitoryCost) ||
      body.dormitoryCost < 0 ||
      body.dormitoryCost > 100000000
    ) {
      return NextResponse.json(
        { error: "Invalid dormitory cost." },
        { status: 400 },
      );
    }
    dormitoryCost = body.dormitoryCost;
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

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    await database.collection("pricing_settings").updateOne(
      { key: "booking_defaults" },
      {
        $set: {
          selectionCosts,
          roomCostPerRoom,
          dormitoryCost,
          extendedLawnCost,
          updatedAt: new Date(),
          updatedBy: session.id,
        },
      },
      { upsert: true },
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Unable to save pricing settings:", error);
    return NextResponse.json(
      { error: "Unable to save suggested costs." },
      { status: 500 },
    );
  }
}
