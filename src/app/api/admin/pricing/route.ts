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
      extraCharges: record?.extraCharges || [],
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
    extraCharges?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid pricing settings." },
      { status: 400 },
    );
  }

  let selectionCosts: Record<string, number> | undefined;

  if (body.selectionCosts !== undefined) {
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
    selectionCosts = {};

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

  const extraChargeOptions: Array<{
    id: string;
    label: string;
    rate: number;
    quantity: number;
    editableLabel: boolean;
  }> = [];

  if (body.extraCharges !== undefined) {
    if (!Array.isArray(body.extraCharges) || body.extraCharges.length > 100) {
      return NextResponse.json(
        { error: "Invalid Other Charges list." },
        { status: 400 },
      );
    }

    const ids = new Set<string>();
    for (const rawOption of body.extraCharges) {
      if (typeof rawOption !== "object" || rawOption === null) {
        return NextResponse.json(
          { error: "Invalid Other Charge option." },
          { status: 400 },
        );
      }

      const option = rawOption as Record<string, unknown>;
      const id = typeof option.id === "string" ? option.id.trim() : "";
      const label = typeof option.label === "string" ? option.label.trim() : "";
      const rate =
        typeof option.rate === "number" ? option.rate : Number(option.rate);
      const quantity =
        typeof option.quantity === "number"
          ? option.quantity
          : Number(option.quantity);

      if (
        !id ||
        ids.has(id) ||
        !label ||
        label.length > 100 ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        rate > 100000000 ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 100000
      ) {
        return NextResponse.json(
          { error: "Check charge names, rates, and quantities." },
          { status: 400 },
        );
      }

      ids.add(id);
      extraChargeOptions.push({
        id,
        label,
        rate,
        quantity,
        editableLabel: option.editableLabel === true,
      });
    }
  }

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");

    const setFields: Record<string, unknown> = {
      updatedAt: new Date(),
      updatedBy: session.id,
    };

    if (selectionCosts !== undefined) setFields.selectionCosts = selectionCosts;
    if (body.roomCostPerRoom !== undefined)
      setFields.roomCostPerRoom = roomCostPerRoom;
    if (body.dormitoryCost !== undefined)
      setFields.dormitoryCost = dormitoryCost;
    if (body.extendedLawnCost !== undefined)
      setFields.extendedLawnCost = extendedLawnCost;
    if (body.extraCharges !== undefined)
      setFields.extraCharges = extraChargeOptions;

    await database
      .collection("pricing_settings")
      .updateOne(
        { key: "booking_defaults" },
        { $set: setFields },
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
