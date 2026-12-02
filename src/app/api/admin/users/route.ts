import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import getMongoClientPromise from "@/lib/mongodb";
import { requireStaffRole } from "@/lib/auth";

export async function GET() {
  const session = await requireStaffRole(["admin"]);
  if (!session) {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 },
    );
  }

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const users = await database
      .collection("staff_users")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      users: users.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        active: user.active !== false,
        createdAt: user.createdAt,
      })),
    });
  } catch (error) {
    console.error("Unable to load staff users:", error);
    return NextResponse.json(
      { error: "Unable to load team members." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await requireStaffRole(["admin"]);
  if (!session) {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 },
    );
  }

  let body: {
    name?: unknown;
    email?: unknown;
    password?: unknown;
    role?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: "Invalid team member details." },
      { status: 400 },
    );
  }

  if (
    typeof body.name !== "string" ||
    typeof body.email !== "string" ||
    typeof body.password !== "string" ||
    (body.role !== "admin" && body.role !== "frontdesk")
  ) {
    return NextResponse.json(
      { error: "Enter a name, email, password, and role." },
      { status: 400 },
    );
  }

  const name = body.name.trim();
  const email = body.email.trim().toLowerCase();
  const password = body.password;

  if (
    name.length < 2 ||
    name.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 8 ||
    password.length > 128
  ) {
    return NextResponse.json(
      { error: "Use a valid email and an 8-character-or-longer password." },
      { status: 400 },
    );
  }

  try {
    const client = await getMongoClientPromise();
    const database = client.db(process.env.MONGODB_DB || "the_royal_dot");
    const users = database.collection("staff_users");

    if (await users.findOne({ email })) {
      return NextResponse.json(
        { error: "A team member already uses this email." },
        { status: 409 },
      );
    }

    await users.insertOne({
      name,
      email,
      role: body.role,
      passwordHash: await bcrypt.hash(password, 12),
      active: true,
      createdAt: new Date(),
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error("Unable to create staff user:", error);
    return NextResponse.json(
      { error: "Unable to add this team member." },
      { status: 500 },
    );
  }
}
