import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import getMongoClientPromise from "@/lib/mongodb";
import { createStaffAppToken, createStaffSession } from "@/lib/auth";

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown };

  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Invalid login details." },
      { status: 400 },
    );
  }

  if (typeof body.email !== "string" || typeof body.password !== "string") {
    return NextResponse.json(
      { error: "Enter your email and password." },
      { status: 400 },
    );
  }

  if (!process.env.MONGODB_URI || !process.env.AUTH_SECRET) {
    return NextResponse.json(
      { error: "Staff login is not configured." },
      { status: 503 },
    );
  }

  const email = body.email.trim().toLowerCase();

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const users = database.collection("staff_users");

    let user = await users.findOne({ email });

    // Optional first-run bootstrap: set ADMIN_EMAIL and ADMIN_PASSWORD locally.
    if (!user && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
      const bootstrapEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
      if (
        email === bootstrapEmail &&
        body.password === process.env.ADMIN_PASSWORD
      ) {
        const result = await users.insertOne({
          name: "Administrator",
          email,
          role: "admin",
          passwordHash: await bcrypt.hash(body.password, 12),
          active: true,
          createdAt: new Date(),
        });
        user = await users.findOne({ _id: result.insertedId });
      }
    }

    if (!user || user.active === false) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    const passwordMatches = await bcrypt.compare(
      body.password,
      String(user.passwordHash),
    );
    if (
      !passwordMatches ||
      (user.role !== "admin" && user.role !== "frontdesk")
    ) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    const staff = {
      id: user._id.toString(),
      name: String(user.name),
      email: String(user.email),
      role: user.role,
    };
    await createStaffSession(staff);

    return NextResponse.json({
      success: true,
      role: user.role,
      ...(request.headers.get("x-client") === "royal-dot-app"
        ? { token: await createStaffAppToken(staff), staff }
        : {}),
    });
  } catch (error) {
    console.error("Unable to process staff login:", error);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 },
    );
  }
}
