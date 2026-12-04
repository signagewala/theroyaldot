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

type ExtraCharge = {
  id: string;
  label: string;
  rate: number;
  quantity: number;
  amount: number;
};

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
    startDate?: unknown;
    startTime?: unknown;
    endDate?: unknown;
    endTime?: unknown;
    selectionCosts?: unknown;
    extendedLawnCost?: unknown;
    selections?: unknown;
    roomCount?: unknown;
    extendedLawn?: unknown;
    extraCharges?: unknown;
    discount?: unknown;
    advanceAmount?: unknown;
    paymentMode?: unknown;
    utrNumber?: unknown;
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

  if (body.selections !== undefined) {
    if (
      !Array.isArray(body.selections) ||
      body.selections.length === 0 ||
      body.selections.some(
        (selection) =>
          typeof selection !== "string" || !allowedSelections.has(selection),
      ) ||
      new Set(body.selections).size !== body.selections.length ||
      (body.selections.includes("full-property") &&
        body.selections.length !== 1)
    ) {
      return NextResponse.json(
        { error: "Invalid requested spaces." },
        { status: 400 },
      );
    }

    update.selections = body.selections;

    if (body.selections.includes("rooms")) {
      if (
        typeof body.roomCount !== "number" ||
        !Number.isInteger(body.roomCount) ||
        body.roomCount < 1 ||
        body.roomCount > 8
      ) {
        return NextResponse.json(
          { error: "Room count must be between 1 and 8." },
          { status: 400 },
        );
      }
      update.roomCount = body.roomCount;
    } else {
      update.roomCount = 0;
    }

    if (typeof body.extendedLawn !== "boolean") {
      return NextResponse.json(
        { error: "Invalid extended lawn selection." },
        { status: 400 },
      );
    }

    const hasLawn =
      body.selections.includes("lawn") ||
      body.selections.includes("full-property");
    if (body.extendedLawn && !hasLawn) {
      return NextResponse.json(
        { error: "Extended lawn requires a lawn selection." },
        { status: 400 },
      );
    }
    update.extendedLawn = hasLawn ? body.extendedLawn : false;
  } else if (body.roomCount !== undefined || body.extendedLawn !== undefined) {
    return NextResponse.json(
      {
        error:
          "Include all requested spaces when changing accommodation details.",
      },
      { status: 400 },
    );
  }

  if (body.extraCharges !== undefined) {
    if (!Array.isArray(body.extraCharges) || body.extraCharges.length > 50) {
      return NextResponse.json(
        { error: "Invalid extra charges." },
        { status: 400 },
      );
    }

    const extraCharges: ExtraCharge[] = [];
    for (const rawCharge of body.extraCharges) {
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

      extraCharges.push({
        id:
          typeof charge.id === "string" && charge.id
            ? charge.id
            : `charge-${extraCharges.length + 1}`,
        label,
        rate,
        quantity,
        amount: rate * quantity,
      });
    }

    const discount =
      typeof body.discount === "number"
        ? body.discount
        : Number(body.discount ?? 0);
    const advanceAmount =
      typeof body.advanceAmount === "number"
        ? body.advanceAmount
        : Number(body.advanceAmount ?? 0);

    if (!Number.isFinite(discount) || discount < 0 || discount > 100000000) {
      return NextResponse.json(
        { error: "Invalid discount amount." },
        { status: 400 },
      );
    }
    if (
      !Number.isFinite(advanceAmount) ||
      advanceAmount < 0 ||
      advanceAmount > 100000000
    ) {
      return NextResponse.json(
        { error: "Invalid advance amount." },
        { status: 400 },
      );
    }

    if (
      body.paymentMode !== undefined &&
      body.paymentMode !== "cash" &&
      body.paymentMode !== "online"
    ) {
      return NextResponse.json(
        { error: "Payment mode must be Cash or Online." },
        { status: 400 },
      );
    }

    const utrNumber =
      typeof body.utrNumber === "string" ? body.utrNumber.trim() : "";
    if (utrNumber.length > 100) {
      return NextResponse.json(
        { error: "UTR number is too long." },
        { status: 400 },
      );
    }

    update.extraCharges = extraCharges;
    update.discount = discount;
    update.advanceAmount = advanceAmount;
    update.paymentMode =
      body.paymentMode === "cash" || body.paymentMode === "online"
        ? body.paymentMode
        : null;
    update.utrNumber = body.paymentMode === "online" ? utrNumber : "";

    update.extraChargeTotal = extraCharges.reduce(
      (sum, charge) => sum + charge.amount,
      0,
    );
  }

  if (
    body.startDate !== undefined ||
    body.startTime !== undefined ||
    body.endDate !== undefined ||
    body.endTime !== undefined
  ) {
    if (
      typeof body.startDate !== "string" ||
      typeof body.startTime !== "string" ||
      typeof body.endDate !== "string" ||
      typeof body.endTime !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid event date or time." },
        { status: 400 },
      );
    }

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

    const startMillis = validDate(body.startDate)
      ? new Date(`${body.startDate}T${body.startTime}:00.000Z`).getTime()
      : NaN;
    const endMillis = validDate(body.endDate)
      ? new Date(`${body.endDate}T${body.endTime}:00.000Z`).getTime()
      : NaN;

    if (
      !validDate(body.startDate) ||
      !validDate(body.endDate) ||
      !timePattern.test(body.startTime) ||
      !timePattern.test(body.endTime) ||
      !Number.isFinite(startMillis) ||
      !Number.isFinite(endMillis) ||
      endMillis <= startMillis
    ) {
      return NextResponse.json(
        { error: "The event end must be after the event start." },
        { status: 400 },
      );
    }

    const billingUnits =
      body.endDate === body.startDate
        ? 1
        : Math.max(
            1,
            Math.round(
              (new Date(`${body.endDate}T00:00:00.000Z`).getTime() -
                new Date(`${body.startDate}T00:00:00.000Z`).getTime()) /
                86400000,
            ),
          );

    update.eventDate = body.startDate;
    update.startDate = body.startDate;
    update.startTime = body.startTime;
    update.endDate = body.endDate;
    update.endTime = body.endTime;
    update.billingUnits = billingUnits;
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

    const existing = await database
      .collection("booking_requests")
      .findOne({ _id: new ObjectId(id) });

    if (!existing) {
      return NextResponse.json(
        { error: "Booking not found." },
        { status: 404 },
      );
    }

    if (body.selections !== undefined && body.selectionCosts === undefined) {
      const selections = body.selections as string[];
      const roomCount = selections.includes("rooms")
        ? (update.roomCount as number)
        : 0;
      const pricing = await database
        .collection("pricing_settings")
        .findOne({ key: "booking_defaults" });

      const configuredCosts =
        pricing?.selectionCosts && typeof pricing.selectionCosts === "object"
          ? (pricing.selectionCosts as Record<string, unknown>)
          : {};
      const recalculatedCosts: Record<string, number> = {};

      for (const selection of selections) {
        const configuredCost = configuredCosts[selection];
        recalculatedCosts[selection] =
          typeof configuredCost === "number" && Number.isFinite(configuredCost)
            ? configuredCost
            : 0;
      }

      if (selections.includes("rooms")) {
        const costPerRoom =
          typeof pricing?.roomCostPerRoom === "number" &&
          Number.isFinite(pricing.roomCostPerRoom)
            ? pricing.roomCostPerRoom
            : 0;
        recalculatedCosts.rooms = costPerRoom * roomCount;
      }

      if (selections.includes("dormitory")) {
        recalculatedCosts.dormitory =
          typeof pricing?.dormitoryCost === "number" &&
          Number.isFinite(pricing.dormitoryCost)
            ? pricing.dormitoryCost
            : 0;
      }

      const configuredExtendedLawnCost =
        typeof pricing?.extendedLawnCost === "number" &&
        Number.isFinite(pricing.extendedLawnCost)
          ? pricing.extendedLawnCost
          : null;

      update.selectionCosts = recalculatedCosts;
      update.extendedLawnCost =
        update.extendedLawn === true ? configuredExtendedLawnCost : null;
      const recalculatedLawnCost =
        typeof update.extendedLawnCost === "number"
          ? update.extendedLawnCost
          : 0;
      update.totalCost =
        Object.values(recalculatedCosts).reduce((sum, cost) => sum + cost, 0) +
        recalculatedLawnCost;
      update.pricingUpdatedAt = new Date();
    }

    if (
      (body.selections !== undefined || body.startDate !== undefined) &&
      body.selectionCosts === undefined
    ) {
      const selections =
        body.selections !== undefined
          ? (body.selections as string[])
          : (existing.selections as string[]) || [];
      const roomCount = selections.includes("rooms")
        ? body.selections !== undefined
          ? (update.roomCount as number)
          : typeof existing.roomCount === "number"
            ? existing.roomCount
            : 0
        : 0;
      const pricing = await database
        .collection("pricing_settings")
        .findOne({ key: "booking_defaults" });

      const configuredCosts =
        pricing?.selectionCosts && typeof pricing.selectionCosts === "object"
          ? (pricing.selectionCosts as Record<string, unknown>)
          : {};
      const billingUnits =
        typeof update.billingUnits === "number"
          ? update.billingUnits
          : typeof existing.billingUnits === "number"
            ? existing.billingUnits
            : 1;
      const recalculatedCosts: Record<string, number> = {};

      for (const selection of selections) {
        const configuredCost = configuredCosts[selection];
        const unitCost =
          typeof configuredCost === "number" && Number.isFinite(configuredCost)
            ? configuredCost
            : 0;
        recalculatedCosts[selection] = unitCost * billingUnits;
      }

      if (selections.includes("rooms")) {
        const costPerRoom =
          typeof pricing?.roomCostPerRoom === "number" &&
          Number.isFinite(pricing.roomCostPerRoom)
            ? pricing.roomCostPerRoom
            : 0;
        recalculatedCosts.rooms = costPerRoom * roomCount * billingUnits;
      }

      if (selections.includes("dormitory")) {
        const dormitoryCost =
          typeof pricing?.dormitoryCost === "number" &&
          Number.isFinite(pricing.dormitoryCost)
            ? pricing.dormitoryCost
            : 0;
        recalculatedCosts.dormitory = dormitoryCost * billingUnits;
      }

      const configuredExtendedLawnCost =
        typeof pricing?.extendedLawnCost === "number" &&
        Number.isFinite(pricing.extendedLawnCost)
          ? pricing.extendedLawnCost
          : null;

      const extendedLawn =
        typeof update.extendedLawn === "boolean"
          ? update.extendedLawn
          : existing.extendedLawn === true;

      update.selectionCosts = recalculatedCosts;
      update.extendedLawnCost =
        extendedLawn && configuredExtendedLawnCost !== null
          ? configuredExtendedLawnCost * billingUnits
          : null;
      const recalculatedLawnCost =
        typeof update.extendedLawnCost === "number"
          ? update.extendedLawnCost
          : 0;
      update.totalCost =
        Object.values(recalculatedCosts).reduce((sum, cost) => sum + cost, 0) +
        recalculatedLawnCost;
      update.pricingUpdatedAt = new Date();
    }

    const effectiveExtraCharges =
      update.extraCharges !== undefined
        ? (update.extraCharges as ExtraCharge[])
        : (existing.extraCharges as ExtraCharge[] | undefined) || [];
    const effectiveDiscount =
      update.discount !== undefined
        ? (update.discount as number)
        : typeof existing.discount === "number"
          ? existing.discount
          : 0;
    const effectiveAdvance =
      update.advanceAmount !== undefined
        ? (update.advanceAmount as number)
        : typeof existing.advanceAmount === "number"
          ? existing.advanceAmount
          : 0;
    const effectiveBaseCost =
      update.totalCost !== undefined
        ? (update.totalCost as number)
        : typeof existing.totalCost === "number"
          ? existing.totalCost
          : 0;

    const extraChargeTotal = effectiveExtraCharges.reduce(
      (sum, charge) => sum + charge.amount,
      0,
    );
    const finalAmount = Math.max(
      0,
      effectiveBaseCost + extraChargeTotal - effectiveDiscount,
    );

    update.extraChargeTotal = extraChargeTotal;
    update.finalAmount = finalAmount;
    update.balanceAmount = Math.max(0, finalAmount - effectiveAdvance);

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
