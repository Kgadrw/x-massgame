"use client";

import { FormEvent, useState } from "react";
import { track } from "@/lib/analytics";

type ParticipantStatus = {
  firstName: string;
  playsRemaining: number;
  maxPlaysPerDay: number;
  fullName: string;
};

type Props = {
  locationSlug: string;
  onSuccess: (participant: ParticipantStatus) => void;
};

export function RegistrationForm({ locationSlug, onSuccess }: Props) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationSlug,
          fullName,
          phone,
          email,
          marketingConsent: false,
          privacyAccepted: true,
        }),
      });
      let data: { error?: string; participant?: ParticipantStatus } = {};
      try {
        data = await res.json();
      } catch {
        setError("Server error. Please try again.");
        return;
      }
      if (!res.ok) {
        track("register_error");
        setError(data.error || "Registration failed");
        return;
      }
      if (!data.participant) {
        track("register_error");
        setError("Registration failed. Please try again.");
        return;
      }
      track("register_submit");
      onSuccess(data.participant);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="reg-form festive-form" onSubmit={handleSubmit} noValidate>
      <label>
        <span className="sr-only">Full Name</span>
        <input
          name="fullName"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Name"
          required
        />
      </label>

      <label>
        <span className="sr-only">Phone Number</span>
        <input
          name="phone"
          autoComplete="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone"
          required
        />
      </label>

      <label>
        <span className="sr-only">Email (optional)</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
        />
      </label>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn-festive" disabled={loading}>
        {loading ? "Saving..." : "SUBMIT"}
      </button>
    </form>
  );
}
