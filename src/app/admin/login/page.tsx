"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export default function StaffLoginPage() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    const form = event.currentTarget;
    const data = new FormData(form);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          password: data.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to sign in.");
      router.push("/admin");
    } catch (loginError) {
      setError(
        loginError instanceof Error ? loginError.message : "Unable to sign in.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="staff-login-page">
      <form className="staff-login-card" onSubmit={submit}>
        <Link className="staff-login-brand" href="/">
          THE ROYAL DOT
        </Link>
        <p className="eyebrow">STAFF PORTAL</p>
        <h1>Welcome back</h1>
        <label>
          Email address
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <p className="staff-form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button button-dark"
          type="submit"
          disabled={submitting}
        >
          {submitting ? "Signing in…" : "Sign in"}{" "}
          <span aria-hidden="true">↗</span>
        </button>
      </form>
    </main>
  );
}
