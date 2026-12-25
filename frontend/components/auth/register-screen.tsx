"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, Smartphone } from "lucide-react";
import { UserRole } from "@/lib/types";
import { registerWithBackend, requestVendorEmailOtp, verifyVendorEmailOtp } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { homeForRole } from "@/lib/role-routes";
import { AuthField, AuthFooter, AuthShell, AuthTextLink, authInputClass, safeNextPath } from "@/components/auth/auth-shell";
import { Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OtpCodeInput } from "@/components/auth/otp-code-input";

// Off until email delivery works. Turn on together with VENDOR_EMAIL_VERIFICATION in the backend.
const vendorEmailVerification = process.env.NEXT_PUBLIC_VENDOR_EMAIL_VERIFICATION === "true";

const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, 15);
const normalizeEmail = (value: string) => value.trim().toLowerCase();
const isValidEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizeEmail(value));

export function RegisterScreen() {
  const router = useRouter();
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessCategory, setBusinessCategory] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [upiId, setUpiId] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [website, setWebsite] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<Exclude<UserRole, "admin">>("user");
  const needsEmailCode = vendorEmailVerification && role === "vendor";
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailChallengeId, setEmailChallengeId] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [emailOtpError, setEmailOtpError] = useState("");
  const [emailOtpMessage, setEmailOtpMessage] = useState("");
  const [emailOtpDevCode, setEmailOtpDevCode] = useState("");
  const [emailOtpExpiresIn, setEmailOtpExpiresIn] = useState(0);
  const [emailOtpCooldown, setEmailOtpCooldown] = useState(0);
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);

  useEffect(() => {
    const requestedRole = new URLSearchParams(window.location.search).get("role");
    if (requestedRole === "user" || requestedRole === "vendor") {
      setRole(requestedRole);
    }
  }, []);

  useEffect(() => {
    if (emailOtpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setEmailOtpCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailOtpCooldown]);

  const resetEmailVerification = () => {
    setEmailChallengeId("");
    setEmailOtp("");
    setEmailVerificationToken("");
    setVerifiedEmail("");
    setEmailOtpError("");
    setEmailOtpMessage("");
    setEmailOtpDevCode("");
    setEmailOtpExpiresIn(0);
    setEmailOtpCooldown(0);
  };

  const changeEmail = (value: string) => {
    setEmail(value);
    if (emailChallengeId || emailVerificationToken) resetEmailVerification();
  };

  const sendEmailOtp = async () => {
    const normalizedEmail = normalizeEmail(email);
    setEmailOtpError("");
    setEmailOtpMessage("");
    if (!isValidEmail(normalizedEmail)) {
      setEmailOtpError("Enter a valid email address before requesting a code.");
      return;
    }
    setIsSendingEmailOtp(true);
    try {
      const response = await requestVendorEmailOtp({ email: normalizedEmail });
      setEmailChallengeId(response.challengeId);
      setEmailOtp("");
      setEmailOtpExpiresIn(response.expiresInSeconds);
      setEmailOtpCooldown(response.resendAfterSeconds);
      setEmailOtpDevCode(response.devOtp ?? "");
      setEmailOtpMessage(response.message);
    } catch (errorValue) {
      setEmailOtpError(errorValue instanceof Error ? errorValue.message : "Could not send the verification email.");
    } finally {
      setIsSendingEmailOtp(false);
    }
  };

  const verifyEmailOtp = async () => {
    if (!emailChallengeId) {
      setEmailOtpError("Request a verification code first.");
      return;
    }
    if (emailOtp.length !== 6) {
      setEmailOtpError("Enter the complete six-digit code.");
      return;
    }
    setEmailOtpError("");
    setIsVerifyingEmailOtp(true);
    try {
      const response = await verifyVendorEmailOtp({
        email: normalizeEmail(email),
        challengeId: emailChallengeId,
        code: emailOtp
      });
      setEmailVerificationToken(response.verificationToken);
      setVerifiedEmail(response.verifiedEmail);
      setEmailOtp("");
      setEmailOtpMessage(response.message);
      setEmailOtpDevCode("");
    } catch (errorValue) {
      setEmailOtpError(errorValue instanceof Error ? errorValue.message : "Email verification failed.");
    } finally {
      setIsVerifyingEmailOtp(false);
    }
  };

  return (
    <AuthShell
      wide
      title="Create an account"
      description={role === "vendor" ? "Tell us about your business. We review every vendor before their stall opens." : "Follow vendors, chat in live rooms and track your orders."}
    >
      <form
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");
        if (!name.trim() || !email.trim() || !phone.trim()) {
          setError("Name, email, and phone are required.");
          return;
        }
        if (!email.includes("@")) {
          setError("Enter a valid email address.");
          return;
        }
        if (needsEmailCode && (!emailVerificationToken || verifiedEmail !== normalizeEmail(email))) {
          setError("Verify the vendor email before submitting the application.");
          return;
        }
        if (password.length < 8) {
          setError("Password must be at least 8 characters.");
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        if (role === "vendor" && (!businessName.trim() || !businessCategory.trim() || !businessDescription.trim())) {
          setError("Business name, category, and description are required for vendor registration.");
          return;
        }
        const urlFields = [instagram, website].filter(Boolean);
        if (urlFields.some((value) => !/^https?:\/\//i.test(value))) {
          setError("Instagram and website links must start with http:// or https://.");
          return;
        }
        setIsSubmitting(true);
        try {
          const result = await registerWithBackend({
            role,
            name,
            owner_name: name,
            business_name: businessName,
            business_category: businessCategory,
            business_description: businessDescription,
            email,
            phone,
            password,
            instagram,
            website,
            whatsapp,
            gst_number: gstNumber,
            fssai_number: fssaiNumber,
            pan_number: panNumber,
            upi_id: upiId,
            bank_account_number: bankAccountNumber,
            ifsc,
            city,
            state: stateName,
            pincode,
            product_categories: businessCategory ? [businessCategory] : [],
            address,
            email_verification_token: needsEmailCode ? emailVerificationToken : undefined
          });
          setCurrentUser(result.user, result.token, result.vendor ?? null);
          window.dispatchEvent(new CustomEvent("ankita:tutorial-auth-success", { detail: { role: result.user.role } }));
          setMessage(result.message ?? "Registration complete.");
          window.setTimeout(() => {
            router.push((result.user.role === "user" && safeNextPath()) || homeForRole(result.user.role));
          }, 400);
        } catch (errorValue) {
          setError(errorValue instanceof Error ? errorValue.message : "Registration failed.");
        } finally {
          setIsSubmitting(false);
        }
      }}
        className="grid gap-5"
      >
        <fieldset data-tour-id="auth-role-selector">
          <legend className="mb-1.5 text-sm font-semibold text-foreground">I want to</legend>
          <div className="grid grid-cols-2 gap-1 rounded-control border border-border bg-muted p-1">
            {([["user", "Shop"], ["vendor", "Sell"]] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={role === value}
                onClick={() => setRole(value)}
                className={cn("min-h-11 rounded-[9px] text-sm font-semibold", role === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        {role === "user" ? (
          <Link href="/register/mobile" className={buttonStyles("secondary", "gap-2")}>
            <Smartphone className="h-4 w-4" aria-hidden />
            Sign up with your phone instead
          </Link>
        ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <AuthField label={role === "vendor" ? "Owner name" : "Full name"} required>
              <input
                data-tour-id="auth-name-input"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={authInputClass}
              />
            </AuthField>
            <AuthField label="Phone number" required hint="digits only">
              <input
                data-tour-id="auth-phone-input"
                autoComplete="tel"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                value={phone}
                onChange={(event) => setPhone(digitsOnly(event.target.value))}
                className={authInputClass}
              />
            </AuthField>
            {needsEmailCode ? (
              <div className="sm:col-span-2">
                <div className="app-card-flat p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div>
                        <p className="text-sm font-bold text-foreground">Verify business email <span className="text-primary">*</span></p>
                        <p className="mt-0.5 text-sm text-muted-foreground">We will send a secure six-digit code.</p>
                      </div>
                    </div>
                    {emailVerificationToken ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">
                        <CheckCircle2 className="h-4 w-4" />
                        Verified
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <input
                      data-tour-id="auth-email-input"
                      autoComplete="email"
                      type="email"
                      value={email}
                      onChange={(event) => changeEmail(event.target.value)}
                      disabled={Boolean(emailVerificationToken)}
                      className={`${authInputClass} flex-1`}
                      placeholder="business@example.com"
                    />
                    {emailVerificationToken ? (
                      <button type="button" onClick={resetEmailVerification} className={buttonStyles("secondary", "min-h-12 shrink-0")}>
                        Change email
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={sendEmailOtp}
                        disabled={isSendingEmailOtp || emailOtpCooldown > 0 || !isValidEmail(email)}
                        className={buttonStyles("primary", "min-h-12 shrink-0")}
                      >
                        {isSendingEmailOtp ? "Sending..." : emailOtpCooldown > 0 ? `Resend in ${emailOtpCooldown}s` : emailChallengeId ? "Resend code" : "Send code"}
                      </button>
                    )}
                  </div>

                  {emailChallengeId && !emailVerificationToken ? (
                    <div className="mt-4 border-t border-border pt-4">
                      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <OtpCodeInput value={emailOtp} onChange={setEmailOtp} label="Email verification code" />
                        <button
                          type="button"
                          onClick={verifyEmailOtp}
                          disabled={isVerifyingEmailOtp || emailOtp.length !== 6}
                          className={buttonStyles("primary", "min-h-14")}
                        >
                          {isVerifyingEmailOtp ? "Verifying..." : "Verify email"}
                        </button>
                      </div>
                      <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock3 className="h-4 w-4" />
                        Code expires in about {Math.max(1, Math.ceil(emailOtpExpiresIn / 60))} minutes.
                      </p>
                    </div>
                  ) : null}

                  {emailOtpDevCode ? <Notice className="mt-3">Test code: {emailOtpDevCode}</Notice> : null}
                  {emailOtpError ? <Notice tone="error" className="mt-3">{emailOtpError}</Notice> : null}
                  {emailOtpMessage ? <Notice tone="success" className="mt-3">{emailOtpMessage}</Notice> : null}
                </div>
              </div>
            ) : (
              <AuthField label="Email" required className="sm:col-span-2">
                <input
                  data-tour-id="auth-email-input"
                  autoComplete="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={authInputClass}
                />
              </AuthField>
            )}
            <AuthField label="Password" hint="at least 8 characters" required>
              <input
                data-tour-id="auth-password-input"
                autoComplete="new-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={authInputClass}
              />
            </AuthField>
            <AuthField label="Confirm password" required>
              <input
                data-tour-id="auth-confirm-password-input"
                autoComplete="new-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className={authInputClass}
              />
            </AuthField>

            {role === "vendor" ? (
              <div className="sm:col-span-2">
                <div data-tour-id="vendor-business-profile" className="border-y border-border py-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-foreground">About your business</p>
                      <p className="mt-1 text-sm text-muted-foreground">Our team reviews these before you can start selling.</p>
                    </div>
                  </div>

                  <fieldset className="mt-5">
                    <legend className="text-base font-bold text-foreground">Business identity</legend>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <AuthField label="Business name" required>
                        <input data-tour-id="vendor-business-name-input" value={businessName} onChange={(event) => setBusinessName(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="Business category" required>
                        <input data-tour-id="vendor-business-category-input" value={businessCategory} onChange={(event) => setBusinessCategory(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="Business description" required className="sm:col-span-2">
                        <textarea placeholder="Describe what you sell, your customers, and your product range." value={businessDescription} onChange={(event) => setBusinessDescription(event.target.value)} className={`${authInputClass} min-h-28 py-3`} />
                      </AuthField>
                    </div>
                  </fieldset>

                  <fieldset className="mt-8">
                    <legend className="text-base font-bold text-foreground">Address and links</legend>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <AuthField label="Instagram URL">
                        <input placeholder="https://instagram.com/yourbusiness" value={instagram} onChange={(event) => setInstagram(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="Website URL">
                        <input placeholder="https://yourbusiness.com" value={website} onChange={(event) => setWebsite(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="WhatsApp contact">
                        <input placeholder="WhatsApp number or link" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="Pincode">
                        <input inputMode="numeric" value={pincode} onChange={(event) => setPincode(digitsOnly(event.target.value).slice(0, 6))} className={authInputClass} />
                      </AuthField>
                      <AuthField label="Business address" className="sm:col-span-2">
                        <textarea placeholder="Street, building, area, and landmark" value={address} onChange={(event) => setAddress(event.target.value)} className={`${authInputClass} min-h-28 py-3`} />
                      </AuthField>
                      <AuthField label="City">
                        <input value={city} onChange={(event) => setCity(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="State">
                        <input value={stateName} onChange={(event) => setStateName(event.target.value)} className={authInputClass} />
                      </AuthField>
                    </div>
                  </fieldset>

                  <fieldset className="mt-8">
                    <legend className="text-base font-bold text-foreground">Tax and payout details</legend>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">You can leave these empty and add them later.</p>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <AuthField label="GST number">
                        <input value={gstNumber} onChange={(event) => setGstNumber(event.target.value.toUpperCase())} className={authInputClass} />
                      </AuthField>
                      <AuthField label="PAN number">
                        <input value={panNumber} onChange={(event) => setPanNumber(event.target.value.toUpperCase())} className={authInputClass} />
                      </AuthField>
                      <AuthField label="FSSAI number" hint="food vendors">
                        <input value={fssaiNumber} onChange={(event) => setFssaiNumber(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="UPI ID">
                        <input placeholder="vendor@upi" value={upiId} onChange={(event) => setUpiId(event.target.value)} className={authInputClass} />
                      </AuthField>
                      <AuthField label="Bank account">
                        <input inputMode="numeric" value={bankAccountNumber} onChange={(event) => setBankAccountNumber(digitsOnly(event.target.value))} className={authInputClass} />
                      </AuthField>
                      <AuthField label="IFSC">
                        <input value={ifsc} onChange={(event) => setIfsc(event.target.value.toUpperCase())} className={authInputClass} />
                      </AuthField>
                    </div>
                  </fieldset>
                </div>
              </div>
            ) : null}
          </div>

        {error ? <Notice tone="error">{error}</Notice> : null}
        {message ? <Notice tone="success">{message}</Notice> : null}
        {needsEmailCode && !emailVerificationToken ? <p className="text-sm text-muted-foreground">Verify your business email above to send your application.</p> : null}
        <button data-tour-id="auth-submit-button" type="submit" disabled={isSubmitting || (needsEmailCode && !emailVerificationToken)} className={buttonStyles("primary", "min-h-12 w-full")}>
          {isSubmitting ? "Sending…" : role === "vendor" ? "Send application" : "Create account"}
        </button>
      </form>
      <AuthFooter>
        <AuthTextLink href="/login" data-tour-id="landing-login-button">Already have an account? Log in</AuthTextLink>
      </AuthFooter>
    </AuthShell>
  );
}
