"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthField, AuthFooter, AuthShell, AuthTextLink, authInputClass, safeNextPath } from "@/components/auth/auth-shell";
import { OtpCodeInput } from "@/components/auth/otp-code-input";
import { Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { requestOtpLogin, requestOtpRegistration, verifyOtpLogin, verifyOtpRegistration } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";

const phonePattern = /^[+0-9\s()-]{8,18}$/;

/** Phone login and phone sign-up are the same two steps; sign-up also asks for a name. */
export function OtpScreen({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const router = useRouter();
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "request" | "verify">("");

  const requestOtp = async () => {
    setError("");
    if (isRegister && name.trim().length < 2) return setError("Enter your full name.");
    if (!phonePattern.test(phone.trim())) return setError("Enter a valid mobile number, for example +91 98765 43210.");
    setBusy("request");
    try {
      const response = isRegister ? await requestOtpRegistration({ phone, name }) : await requestOtpLogin({ phone });
      setChallengeId(response.challengeId);
      setCode("");
      setDevOtp(response.devOtp || "");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not send the code.");
    } finally {
      setBusy("");
    }
  };

  const verifyOtp = async () => {
    setError("");
    if (code.length !== 6) return setError("Enter the 6-digit code from your SMS.");
    setBusy("verify");
    try {
      const result = isRegister ? await verifyOtpRegistration({ phone, challengeId, code, name }) : await verifyOtpLogin({ phone, challengeId, code });
      setCurrentUser(result.user, result.token, result.vendor ?? null);
      window.dispatchEvent(new CustomEvent("ankita:tutorial-auth-success", { detail: { role: result.user.role } }));
      router.push(safeNextPath() ?? "/");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "That code did not work.");
    } finally {
      setBusy("");
    }
  };

  return (
    <AuthShell
      title={isRegister ? "Sign up with your phone" : "Log in with your phone"}
      description={challengeId ? `We sent a 6-digit code to ${phone}.` : "We'll text you a 6-digit code. For customer accounts only."}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void (challengeId ? verifyOtp() : requestOtp());
        }}
        className="grid gap-4"
      >
        {challengeId ? (
          <OtpCodeInput value={code} onChange={setCode} />
        ) : (
          <>
            {isRegister ? (
              <AuthField label="Full name">
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className={authInputClass} />
              </AuthField>
            ) : null}
            <AuthField label="Mobile number">
              <input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" placeholder="e.g. +91 98765 43210" className={authInputClass} />
            </AuthField>
          </>
        )}
        {devOtp ? <Notice>Test code: {devOtp}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button type="submit" disabled={Boolean(busy)} className={buttonStyles("primary", "min-h-12 w-full")}>
          {busy === "request" ? "Sending…" : busy === "verify" ? "Checking…" : !challengeId ? "Send code" : isRegister ? "Create account" : "Log in"}
        </button>
        {challengeId ? (
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" onClick={() => setChallengeId("")} className={buttonStyles("ghost", "px-3")}>Change number</button>
            <button type="button" onClick={requestOtp} disabled={Boolean(busy)} className={buttonStyles("ghost", "px-3")}>Resend code</button>
          </div>
        ) : null}
      </form>
      <AuthFooter>
        <AuthTextLink href={isRegister ? "/register" : "/login"}>Use email instead</AuthTextLink>
        <AuthTextLink href={isRegister ? "/login/otp" : "/register/mobile"}>{isRegister ? "Already have an account? Log in" : "New here? Create an account"}</AuthTextLink>
      </AuthFooter>
    </AuthShell>
  );
}
