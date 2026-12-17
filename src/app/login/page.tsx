"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import {
  loginUser,
  requestOtpLogin,
  storeAuth,
  verifyOtpLogin,
} from "@/lib/auth";
import styles from "../auth.module.css";

function destinationForRole(role: string): string {
  return role === "ADMIN" ? "/admin" : "/customer";
}

export default function LoginPage() {
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // OTP login state
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [info, setInfo] = useState("");

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const formData = new FormData(event.currentTarget);
      const submittedEmail = String(formData.get("email") || email).trim();
      const submittedPassword = String(formData.get("password") || password);
      const result = await loginUser({ email: submittedEmail, password: submittedPassword });
      if (result.role !== "CUSTOMER" && result.role !== "ADMIN") {
        throw new Error("Your account has an unsupported role. Please contact support.");
      }
      storeAuth(result);
      window.location.assign(destinationForRole(result.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await requestOtpLogin(email.trim());
      setInfo(res.message);
      setDevOtp(res.devOtp);
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send login code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await verifyOtpLogin({ email: email.trim(), otp: otp.trim() });
      if (result.role !== "CUSTOMER" && result.role !== "ADMIN") {
        throw new Error("Your account has an unsupported role. Please contact support.");
      }
      storeAuth(result);
      window.location.assign(destinationForRole(result.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.brand}>ANANGA<span>®</span></Link>
      <section className={styles.card}>
        <p className={styles.eyebrow}>WELCOME BACK</p>
        <h1>Sign in to ANANGA</h1>
        <p className={styles.intro}>Sign in with your password or a quick 6-digit email code.</p>

        <div className={styles.modeTabs}>
          <button
            type="button"
            className={`${styles.modeTab} ${mode === "password" ? styles.modeTabActive : ""}`}
            onClick={() => {
              setMode("password");
              setError("");
              setInfo("");
            }}
          >
            Password
          </button>
          <button
            type="button"
            className={`${styles.modeTab} ${mode === "otp" ? styles.modeTabActive : ""}`}
            onClick={() => {
              setMode("otp");
              setError("");
              setInfo("");
            }}
          >
            Email OTP (6-Digit)
          </button>
        </div>

        {mode === "password" ? (
          <form onSubmit={handlePasswordSubmit} className={styles.form}>
            <div className={styles.fieldGroup}>
              <label htmlFor="login-email" className={styles.fieldLabel}>
                Email address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={190}
                placeholder="you@example.com"
              />
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="login-password" className={styles.fieldLabel}>
                Password
              </label>
              <div className={styles.passwordWrap}>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  maxLength={72}
                  placeholder="Your password"
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div className={styles.forgotRow}>
              <Link href="/forgot-password" className={styles.forgotLink}>
                Forgot password?
              </Link>
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.submit} type="submit" disabled={busy}>
              {busy ? "SIGNING IN…" : "SIGN IN"}
            </button>
          </form>
        ) : !otpSent ? (
          <form onSubmit={handleRequestOtp} className={styles.form}>
            <div className={styles.fieldGroup}>
              <label htmlFor="otp-email" className={styles.fieldLabel}>
                Email address
              </label>
              <input
                id="otp-email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={190}
                placeholder="you@example.com"
              />
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.submit} type="submit" disabled={busy}>
              {busy ? "SENDING CODE…" : "SEND 6-DIGIT LOGIN CODE"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className={styles.form}>
            {info && <p className={styles.success}>{info}</p>}
            {devOtp && (
              <p className={styles.devOtpBanner}>
                <strong>Dev Mock Mail Mode:</strong> Your 6-digit login OTP is{" "}
                <strong style={{ letterSpacing: "2px", fontSize: "14px" }}>{devOtp}</strong>
              </p>
            )}
            <div className={styles.fieldGroup}>
              <label htmlFor="login-otp-code" className={styles.fieldLabel}>
                6-Digit Login Code
              </label>
              <input
                id="login-otp-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                placeholder="Enter 6-digit code"
              />
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.submit} type="submit" disabled={busy}>
              {busy ? "VERIFYING…" : "VERIFY & SIGN IN"}
            </button>
            <div className={styles.forgotRow}>
              <a
                href="#change-email"
                className={styles.forgotLink}
                onClick={(e) => {
                  e.preventDefault();
                  setOtpSent(false);
                  setOtp("");
                  setDevOtp(null);
                  setError("");
                }}
              >
                Use a different email / resend code
              </a>
            </div>
          </form>
        )}

        <p className={styles.switch}>New to ANANGA? <Link href="/register">Create an account</Link></p>
      </section>
      <Link href="/" className={styles.back}>← Back to the ANANGA store</Link>
    </main>
  );
}
