"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { loginUser, storeAdminAuth } from "@/lib/auth";
import styles from "../../auth.module.css";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const formData = new FormData(event.currentTarget);
      const submittedEmail = String(formData.get("email") || email).trim();
      const submittedPassword = String(formData.get("password") || password);
      const result = await loginUser({
        email: submittedEmail,
        password: submittedPassword,
      });
      if (result.role !== "ADMIN") {
        throw new Error(
          "This portal is restricted to ANANGA Administrators. Please use the customer sign-in page.",
        );
      }
      storeAdminAuth(result);
      window.location.assign("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin login failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <Link
        href="/admin/login"
        className={styles.brand}
        style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}
      >
        <img
          src="/ananga-phoenix-logo.png"
          alt="ANANGA Phoenix Emblem"
          style={{ width: 38, height: 38, objectFit: "contain" }}
        />
        <span>
          ANANGA<span>®</span>
        </span>
      </Link>
      <section className={styles.card}>
        <p className={styles.eyebrow}>ADMIN OPERATIONS CONSOLE</p>
        <h1>Administrator Sign In</h1>
        <p className={styles.intro}>
          Your admin session is isolated from the customer storefront. Signing in or out here will
          not affect customer browsing sessions.
        </p>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.fieldGroup}>
            <label htmlFor="admin-email" className={styles.fieldLabel}>
              Admin Email
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@ananga.in"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="admin-password" className={styles.fieldLabel}>
              Password
            </label>
            <div className={styles.passwordWrap}>
              <input
                id="admin-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
              />
              <button
                type="button"
                className={styles.showBtn}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <button type="submit" className={styles.submitBtn} disabled={busy}>
            {busy ? "Signing in…" : "SIGN IN TO ADMIN CONSOLE"}
          </button>
        </form>

        <p className={styles.switchLink}>
          Looking for the storefront? <Link href="/">Open ANANGA Storefront</Link>
        </p>
      </section>
    </main>
  );
}
