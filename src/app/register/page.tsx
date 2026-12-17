"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { registerCustomer, storeAuth } from "@/lib/auth";
import styles from "../auth.module.css";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }
    if (password.length > 72) {
      setError("Password must be 72 characters or fewer.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const result = await registerCustomer({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });
      // Registration endpoint currently returns tokens; accept only the expected customer role.
      if (result.role !== "CUSTOMER") {
        throw new Error("Unexpected account role returned. Please contact support.");
      }
      storeAuth(result);
      window.location.assign("/customer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.brand}>ANANGA<span>®</span></Link>
      <section className={styles.card}>
        <p className={styles.eyebrow}>YOUR EVERYDAY, ELEVATED</p>
        <h1>Create your account</h1>
        <p className={styles.intro}>Join ANANGA for a more personal shopping experience.</p>

        <form onSubmit={handleSubmit} className={styles.form}>
          <label>
            Full name
            <input autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={120} placeholder="Your full name" />
          </label>
          <label>
            Email address
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={190} placeholder="you@example.com" />
          </label>
          <label>
            Password
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={72} placeholder="At least 8 characters" />
          </label>
          <label>
            Confirm password
            <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} maxLength={72} placeholder="Enter password again" />
          </label>

          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.submit} type="submit" disabled={busy}>
            {busy ? "CREATING ACCOUNT…" : "CREATE CUSTOMER ACCOUNT"}
          </button>
        </form>
        <p className={styles.switch}>Already registered? <Link href="/login">Sign in</Link></p>
        <p className={styles.note}>New registrations are assigned the CUSTOMER role by the backend.</p>
      </section>
      <Link href="/" className={styles.back}>← Back to the ANANGA store</Link>
    </main>
  );
}
