"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { confirmPasswordReset, requestPasswordResetOtp } from "@/lib/auth";
import styles from "../auth.module.css";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleRequestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await requestPasswordResetOtp(email.trim());
      setInfo(res.message);
      setDevOtp(res.devOtp);
      setStep("confirm");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await confirmPasswordReset({
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      setInfo(res.message);
      setDevOtp(null);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.brand}>ANANGA<span>®</span></Link>
      <section className={styles.card}>
        <p className={styles.eyebrow}>ACCOUNT RECOVERY</p>
        <h1>Reset your password</h1>

        {step === "request" && (
          <>
            <p className={styles.intro}>
              Enter your registered email address and we will send you a 6-digit verification code.
            </p>
            <form onSubmit={handleRequestOtp} className={styles.form}>
              <label>
                Email address
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  maxLength={190}
                  placeholder="you@example.com"
                />
              </label>
              {error && <p className={styles.error} role="alert">{error}</p>}
              <button className={styles.submit} type="submit" disabled={busy}>
                {busy ? "SENDING CODE…" : "SEND 6-DIGIT OTP"}
              </button>
            </form>
          </>
        )}

        {step === "confirm" && (
          <>
            <p className={styles.intro}>
              Enter the 6-digit code sent to <strong>{email}</strong> and choose a new password.
            </p>
            <form onSubmit={handleConfirmReset} className={styles.form}>
              {info && <p className={styles.success}>{info}</p>}
              {devOtp && (
                <p className={styles.devOtpBanner}>
                  <strong>Dev Mock Mail Mode:</strong> Your 6-digit OTP is{" "}
                  <strong style={{ letterSpacing: "2px", fontSize: "14px" }}>{devOtp}</strong>
                  <br />
                  (Also saved in <code>auth-service/target/mail-previews/</code>. When SMTP is configured, this banner is hidden and the code is emailed directly.)
                </p>
              )}
              <label>
                6-Digit Verification Code
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  placeholder="Enter 6-digit code"
                />
              </label>
              <div className={styles.fieldGroup}>
                <label htmlFor="reset-new-password" className={styles.fieldLabel}>
                  New Password
                </label>
                <div className={styles.passwordWrap}>
                  <input
                    id="reset-new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    maxLength={72}
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
              <label>
                Confirm New Password
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  maxLength={72}
                  placeholder="Re-enter new password"
                />
              </label>
              {error && <p className={styles.error} role="alert">{error}</p>}
              <button className={styles.submit} type="submit" disabled={busy}>
                {busy ? "RESETTING PASSWORD…" : "UPDATE PASSWORD"}
              </button>
            </form>
            <p className={styles.switch}>
              Didn&apos;t get the code?{" "}
              <a
                href="#resend"
                onClick={(e) => {
                  e.preventDefault();
                  setStep("request");
                  setError("");
                }}
              >
                Request a new code
              </a>
            </p>
          </>
        )}

        {step === "done" && (
          <div className={styles.form} style={{ marginTop: "18px" }}>
            <p className={styles.success}>{info}</p>
            <Link
              href="/login"
              className={styles.submit}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}
            >
              SIGN IN WITH NEW PASSWORD
            </Link>
          </div>
        )}

        <p className={styles.switch}>
          Remembered your password? <Link href="/login">Back to Sign in</Link>
        </p>
      </section>
      <Link href="/" className={styles.back}>← Back to the ANANGA store</Link>
    </main>
  );
}
