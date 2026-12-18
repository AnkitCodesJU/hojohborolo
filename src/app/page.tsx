"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandHeader } from "@/components/BrandHeader";
import { Button, Card, Notice } from "@/components/ui";
import {
  EVENT_DATE,
  EVENT_EDITION,
  EVENT_NAME,
  EVENT_ORG,
  EVENT_TIME,
  EVENT_VENUE,
} from "@/config/event";
import type { UserSession } from "@/types/event";

const INPUT_CLASS =
  "h-10 w-full rounded-md border border-[#DCDAD3] bg-white px-3 text-sm text-[#17181A] outline-none transition placeholder:text-[#A3A5A8] focus:border-[#1B5E37] focus:ring-2 focus:ring-[#1B5E37]/15";

const SCORING_ROWS = [
  { label: "Organising committee", detail: "2 judges × 0–30", points: 60 },
  { label: "Peer voting", detail: "19 teams × 0–10", points: 190 },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { user: UserSession | null }) => {
        if (!active) return;
        if (data.user) {
          router.replace(data.user.role === "admin" ? "/admin" : "/vote");
        } else {
          setCheckingSession(false);
        }
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, accessCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Invalid email or access code.");
        setSubmitting(false);
        return;
      }
      const user = data.user as UserSession;
      router.push(user.role === "admin" ? "/admin" : "/vote");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen">
      <BrandHeader showStageLink />

      <main className="mx-auto grid max-w-5xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_400px] lg:gap-16 lg:py-20">
        <section>
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#1B5E37]">
            {EVENT_ORG}
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[#17181A] sm:text-5xl">
            {EVENT_NAME}
          </h1>
          <p className="mt-2 text-lg text-[#6B6D70]">
            {EVENT_EDITION} · Judging portal
          </p>

          <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[#4A4C50]">
            Twenty finalist teams present for up to three minutes each. When a
            presentation ends, a 45-second voting window opens for the other
            teams and the organising committee.
          </p>

          <div className="mt-10 max-w-lg">
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#8A8C8F]">
              Scoring
            </h2>
            <dl className="mt-3 divide-y divide-[#E6E4DE] border-y border-[#E6E4DE] text-sm">
              {SCORING_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_auto_4rem] items-baseline gap-4 py-3"
                >
                  <dt className="text-[#17181A]">{row.label}</dt>
                  <dd className="text-[#8A8C8F]">{row.detail}</dd>
                  <dd className="text-right font-mono tabular-nums text-[#17181A]">
                    {row.points}
                  </dd>
                </div>
              ))}
              <div className="grid grid-cols-[1fr_auto_4rem] items-baseline gap-4 py-3">
                <dt className="font-medium text-[#17181A]">Total</dt>
                <dd />
                <dd className="text-right font-mono font-semibold tabular-nums text-[#1B5E37]">
                  250
                </dd>
              </div>
            </dl>
          </div>

          <dl className="mt-8 grid max-w-lg grid-cols-1 gap-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#8A8C8F]">Date</dt>
              <dd className="mt-1 text-[#17181A]">
                {EVENT_DATE}
                <span className="block text-[#6B6D70]">{EVENT_TIME}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#8A8C8F]">Venue</dt>
              <dd className="mt-1 text-[#17181A]">{EVENT_VENUE}</dd>
            </div>
          </dl>
        </section>

        <section>
          <Card className="p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-[#17181A]">Sign in</h2>
            <p className="mt-1 text-sm text-[#6B6D70]">
              Use your registered email and the access code shared with your
              team.
            </p>

            {checkingSession ? (
              <p className="py-12 text-center text-sm text-[#8A8C8F]">
                Checking session…
              </p>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="email"
                    className="block text-[13px] font-medium text-[#17181A]"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="accessCode"
                    className="block text-[13px] font-medium text-[#17181A]"
                  >
                    Access code
                  </label>
                  <input
                    id="accessCode"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                {error && <Notice tone="danger">{error}</Notice>}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  className="w-full"
                >
                  {submitting ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            )}
          </Card>

          <p className="mt-4 text-center text-[13px] text-[#8A8C8F]">
            <Link
              href="/stage"
              className="font-medium text-[#1B5E37] underline-offset-4 hover:underline"
            >
              Open stage display
            </Link>
            <span className="mx-2 text-[#D6D4CD]">·</span>
            <Link
              href="/results"
              className="font-medium text-[#1B5E37] underline-offset-4 hover:underline"
            >
              Official results
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
