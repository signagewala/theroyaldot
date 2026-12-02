import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

export type StaffRole = "admin" | "frontdesk";

export type StaffSession = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
};

const cookieName = "royal_dot_staff_session";

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not configured.");
  }
  return new TextEncoder().encode(secret);
}

export async function createStaffSession(session: StaffSession) {
  const token = await new SignJWT({ staff: session })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSecret());

  const cookieStore = await cookies();
  cookieStore.set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearStaffSession() {
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}

export async function getStaffSession(): Promise<StaffSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    const staff = payload.staff;
    if (
      typeof staff !== "object" ||
      staff === null ||
      !("role" in staff) ||
      (staff.role !== "admin" && staff.role !== "frontdesk")
    ) {
      return null;
    }

    return staff as StaffSession;
  } catch {
    return null;
  }
}

export async function requireStaffRole(roles: StaffRole[]) {
  const session = await getStaffSession();
  if (!session || !roles.includes(session.role)) return null;
  return session;
}
