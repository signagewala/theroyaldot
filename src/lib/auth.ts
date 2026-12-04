import { cookies, headers } from "next/headers";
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

async function signStaffToken(session: StaffSession, expiresIn: string) {
  return new SignJWT({ staff: session })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecret());
}

// Long-lived token for the offline-capable mobile app.
export function createStaffAppToken(session: StaffSession) {
  return signStaffToken(session, "30d");
}

export async function createStaffSession(session: StaffSession) {
  const token = await signStaffToken(session, "12h");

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
  const authorization = (await headers()).get("authorization");
  const bearer = authorization?.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : undefined;
  const token = bearer || cookieStore.get(cookieName)?.value;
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
