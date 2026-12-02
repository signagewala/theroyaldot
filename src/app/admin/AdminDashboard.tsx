"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

const selectionTitles: Record<string, string> = {
  "full-property": "The complete property",
  hall: "Full banquet hall",
  "half-hall": "Half banquet hall",
  lawn: "The garden lawn",
  rooms: "Guest rooms",
  dormitory: "Dormitory",
};

const statusLabels: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

type Booking = {
  id: string;
  name: string;
  email: string;
  phone: string;
  eventDate: string;
  guests: number;
  selections: string[];
  extendedLawn: boolean;
  notes: string;
  status: string;
  selectionCosts: Record<string, number>;
  extendedLawnCost: number | null;
  totalCost: number | null;
  internalNotes: string;
  createdAt: string;
  roomCount: number;
};

type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "frontdesk";
  active: boolean;
};

export default function AdminDashboard({
  name,
  role,
}: {
  name: string;
  role: "admin" | "frontdesk";
}) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"bookings" | "pricing" | "team">(
    "bookings",
  );
  const [defaultSelectionCosts, setDefaultSelectionCosts] = useState<
    Record<string, number>
  >({});
  const [defaultExtendedLawnCost, setDefaultExtendedLawnCost] = useState<
    number | null
  >(null);
  const [defaultRoomCost, setDefaultRoomCost] = useState<number | null>(null);
  const [defaultDormitoryCost, setDefaultDormitoryCost] = useState<
    number | null
  >(null);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function loadInitialData() {
      try {
        const responses =
          role === "admin"
            ? await Promise.all([
                fetch("/api/admin/bookings", { cache: "no-store" }),
                fetch("/api/admin/users", { cache: "no-store" }),
                fetch("/api/admin/pricing", { cache: "no-store" }),
              ])
            : await Promise.all([
                fetch("/api/admin/bookings", { cache: "no-store" }),
                fetch("/api/admin/pricing", { cache: "no-store" }),
              ]);

        const bookingResult = await responses[0].json();
        if (!responses[0].ok)
          throw new Error(bookingResult.error || "Unable to load bookings.");

        if (!cancelled) setBookings(bookingResult.bookings);

        if (role === "admin" && responses[1]) {
          const userResult = await responses[1].json();
          if (!responses[1].ok)
            throw new Error(userResult.error || "Unable to load team members.");
          if (!cancelled) setUsers(userResult.users);
        }

        const pricingIndex = role === "admin" ? 2 : 1;
        if (responses[pricingIndex]) {
          const pricingResult = await responses[pricingIndex].json();
          if (!responses[pricingIndex].ok)
            throw new Error(
              pricingResult.error || "Unable to load suggested costs.",
            );
          if (!cancelled) {
            setDefaultSelectionCosts(pricingResult.selectionCosts || {});
            setDefaultExtendedLawnCost(pricingResult.extendedLawnCost ?? null);
            setDefaultRoomCost(pricingResult.roomCostPerRoom ?? null);
            setDefaultDormitoryCost(pricingResult.dormitoryCost ?? null);
          }
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load dashboard.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [role]);

  async function updateBooking(id: string, body: object) {
    setError("");
    const response = await fetch(`/api/admin/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Unable to update booking.");
    await loadBookings();
  }

  async function saveDetails(booking: Booking) {
    const statusElement = document.querySelector<HTMLSelectElement>(
      `[data-status="${booking.id}"]`,
    );
    const notesElement = document.querySelector<HTMLTextAreaElement>(
      `[data-notes="${booking.id}"]`,
    );

    try {
      await updateBooking(booking.id, {
        status: statusElement?.value,
        internalNotes: notesElement?.value,
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save changes.",
      );
    }
  }

  async function savePricing(booking: Booking) {
    const selectionCosts: Record<string, number> = {};
    booking.selections.forEach((selection) => {
      const input = document.querySelector<HTMLInputElement>(
        `[data-cost="${booking.id}:${selection}"]`,
      );
      selectionCosts[selection] = Number(input?.value || 0);
    });

    const lawnInput = document.querySelector<HTMLInputElement>(
      `[data-cost="${booking.id}:extended-lawn"]`,
    );

    try {
      await updateBooking(booking.id, {
        selectionCosts,
        extendedLawnCost:
          booking.extendedLawn && lawnInput
            ? Number(lawnInput.value || 0)
            : null,
      });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save pricing.",
      );
    }
  }

  async function saveDefaultPricing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);

    const selectionCosts: Record<string, number> = {
      "full-property": Number(data.get("cost-full-property") || 0),
      hall: Number(data.get("cost-hall") || 0),
      "half-hall": Number(data.get("cost-half-hall") || 0),
      lawn: Number(data.get("cost-lawn") || 0),
    };
    const lawnValue = data.get("cost-extended-lawn");
    const roomCost = Number(data.get("cost-per-room") || 0);
    const dormitoryCost = Number(data.get("cost-dormitory") || 0);

    try {
      const response = await fetch("/api/admin/pricing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectionCosts,
          extendedLawnCost: lawnValue === "" ? null : Number(lawnValue || 0),
          roomCostPerRoom: roomCost,
          dormitoryCost,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to save suggested costs.");

      setDefaultSelectionCosts(selectionCosts);
      setDefaultRoomCost(roomCost);
      setDefaultDormitoryCost(dormitoryCost);
      setDefaultExtendedLawnCost(
        lawnValue === "" ? null : Number(lawnValue || 0),
      );
    } catch (pricingError) {
      setError(
        pricingError instanceof Error
          ? pricingError.message
          : "Unable to save suggested costs.",
      );
    }
  }

  async function addTeamMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          password: data.get("password"),
          role: data.get("role"),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Unable to add team member.");
      form.reset();
      await loadUsers();
    } catch (teamError) {
      setError(
        teamError instanceof Error
          ? teamError.message
          : "Unable to add team member.",
      );
    }
  }

  async function loadBookings() {
    const response = await fetch("/api/admin/bookings", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Unable to load bookings.");
    setBookings(result.bookings);
  }

  async function loadUsers() {
    if (role !== "admin") return;
    const response = await fetch("/api/admin/users", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Unable to load team members.");
    setUsers(result.users);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
  }

  if (loading)
    return <main className="staff-loading">Loading staff portal…</main>;

  return (
    <main className="staff-dashboard">
      <header className="staff-header">
        <Link className="staff-brand" href="/">
          THE ROYAL DOT
        </Link>
        <div>
          <strong>{name}</strong>
          <span>
            {role === "admin" ? "Administrator" : "Front Desk Officer"}
          </span>
        </div>
        <button type="button" onClick={logout}>
          Sign out
        </button>
      </header>

      <div className="staff-content">
        <div className="staff-tabs">
          <button
            className={activeTab === "bookings" ? "active" : ""}
            onClick={() => setActiveTab("bookings")}
          >
            Booking enquiries
          </button>
          {role === "admin" && (
            <>
              <button
                className={activeTab === "team" ? "active" : ""}
                onClick={() => setActiveTab("team")}
              >
                Team members
              </button>
              <button
                className={activeTab === "pricing" ? "active" : ""}
                onClick={() => setActiveTab("pricing")}
              >
                Suggested pricing
              </button>
            </>
          )}
        </div>

        {error && (
          <p className="staff-form-error" role="alert">
            {error}
          </p>
        )}

        {activeTab === "bookings" ? (
          <section>
            <div className="staff-section-heading">
              <div>
                <p className="eyebrow">PRIVATE STAFF VIEW</p>
                <h1>Booking enquiries</h1>
              </div>
              <span>{bookings.length} requests</span>
            </div>

            <div className="booking-list">
              {bookings.map((booking) => (
                <article className="staff-booking" key={booking.id}>
                  <div className="staff-booking-head">
                    <div>
                      <h2>{booking.name}</h2>
                      <p>
                        {booking.email} · {booking.phone}
                      </p>
                    </div>
                    <span className={`status-pill status-${booking.status}`}>
                      {statusLabels[booking.status] || booking.status}
                    </span>
                  </div>

                  <div className="staff-booking-grid">
                    <div>
                      <span>Event date</span>
                      <strong>{booking.eventDate}</strong>
                    </div>
                    <div>
                      <span>Guests</span>
                      <strong>{booking.guests}</strong>
                    </div>
                    <div>
                      <span>Submitted</span>
                      <strong>
                        {new Date(booking.createdAt).toLocaleDateString(
                          "en-IN",
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>Private total</span>
                      <strong>
                        ₹
                        {Number(booking.totalCost || 0).toLocaleString("en-IN")}
                      </strong>
                    </div>
                  </div>

                  <div className="staff-two-columns">
                    <div className="staff-selections">
                      <h3>Requested spaces</h3>
                      {booking.selections.map((selection) => (
                        <div className="staff-cost-row" key={selection}>
                          <span>{selectionTitles[selection] || selection}</span>
                          {role === "admin" ? (
                            <label>
                              <span>₹</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                defaultValue={
                                  booking.selectionCosts[selection] ?? 0
                                }
                                data-cost={`${booking.id}:${selection}`}
                              />
                            </label>
                          ) : (
                            <strong>
                              ₹
                              {Number(
                                booking.selectionCosts[selection] || 0,
                              ).toLocaleString("en-IN")}
                            </strong>
                          )}
                        </div>
                      ))}
                      {booking.extendedLawn && (
                        <div className="staff-cost-row">
                          <span>Extended lawn</span>
                          {role === "admin" ? (
                            <label>
                              <span>₹</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                defaultValue={booking.extendedLawnCost ?? 0}
                                data-cost={`${booking.id}:extended-lawn`}
                              />
                            </label>
                          ) : (
                            <strong>
                              ₹
                              {Number(
                                booking.extendedLawnCost || 0,
                              ).toLocaleString("en-IN")}
                            </strong>
                          )}
                        </div>
                      )}
                      {role === "admin" && (
                        <button
                          type="button"
                          className="staff-save-button"
                          onClick={() => savePricing(booking)}
                        >
                          Save private costs
                        </button>
                      )}
                    </div>

                    <div className="staff-details">
                      <h3>Customer notes</h3>
                      <p>{booking.notes || "No additional notes."}</p>
                      <label>
                        Status
                        <select
                          defaultValue={booking.status}
                          data-status={booking.id}
                        >
                          {Object.entries(statusLabels).map(
                            ([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <label>
                        Internal notes
                        <textarea
                          rows={3}
                          defaultValue={booking.internalNotes}
                          data-notes={booking.id}
                        />
                      </label>
                      <button
                        type="button"
                        className="staff-save-button"
                        onClick={() => saveDetails(booking)}
                      >
                        Save status & notes
                      </button>
                    </div>
                  </div>

                  {booking.roomCount > 0 && (
                    <p className="room-request-summary">
                      <strong>Rooms required:</strong> {booking.roomCount} of 8
                    </p>
                  )}
                </article>
              ))}

              {!bookings.length && (
                <p className="staff-empty">No booking enquiries yet.</p>
              )}
            </div>
          </section>
        ) : activeTab === "pricing" ? (
          <section>
            <div className="staff-section-heading">
              <div>
                <p className="eyebrow">DASHBOARD SETTINGS</p>
                <h1>Suggested pricing</h1>
              </div>
            </div>

            <form className="staff-pricing-form" onSubmit={saveDefaultPricing}>
              <div className="staff-pricing-grid">
                <div>
                  <label>
                    Full property
                    <input
                      name="cost-full-property"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts["full-property"] ?? 0}
                    />
                  </label>
                  <label>
                    Full banquet hall
                    <input
                      name="cost-hall"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts.hall ?? 0}
                    />
                  </label>
                  <label>
                    Half banquet hall
                    <input
                      name="cost-half-hall"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts["half-hall"] ?? 0}
                    />
                  </label>
                  <label>
                    The garden lawn
                    <input
                      name="cost-lawn"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultSelectionCosts.lawn ?? 0}
                    />
                  </label>
                </div>
                <div>
                  <label>
                    Extended lawn
                    <input
                      name="cost-extended-lawn"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultExtendedLawnCost ?? 0}
                    />
                  </label>
                  <label>
                    Cost per room
                    <input
                      name="cost-per-room"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultRoomCost ?? 0}
                    />
                  </label>
                  <label>
                    Dormitory cost
                    <input
                      name="cost-dormitory"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={defaultDormitoryCost ?? 0}
                    />
                  </label>
                </div>
              </div>
              <button type="submit" className="staff-save-button">
                Save suggested costs
              </button>
            </form>
          </section>
        ) : (
          <section>
            <div className="staff-section-heading">
              <div>
                <p className="eyebrow">ROLE MANAGEMENT</p>
                <h1>Team members</h1>
              </div>
              <span>{users.length} staff accounts</span>
            </div>

            <form className="staff-team-form" onSubmit={addTeamMember}>
              <h2>Add team member</h2>
              <div>
                <label>
                  Full name
                  <input name="name" required />
                </label>
                <label>
                  Email address
                  <input name="email" type="email" required />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    minLength={8}
                    required
                  />
                </label>
                <label>
                  Role
                  <select name="role" defaultValue="frontdesk">
                    <option value="frontdesk">Front Desk Officer</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
              </div>
              <button type="submit" className="staff-save-button">
                Add team member
              </button>
            </form>

            <div className="staff-user-list">
              {users.map((user) => (
                <article key={user.id}>
                  <div>
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <span className="status-pill">
                    {user.role === "admin" ? "Admin" : "Front Desk Officer"}
                  </span>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
