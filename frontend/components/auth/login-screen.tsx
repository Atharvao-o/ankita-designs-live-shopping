"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Smartphone } from "lucide-react";
import { AuthField, AuthFooter, AuthShell, AuthTextLink, authInputClass, safeNextPath } from "@/components/auth/auth-shell";
import { Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { useExpoStore } from "@/lib/cart-store";
import { homeForRole } from "@/lib/role-routes";
import { loginWithBackend, loginWithGoogle } from "@/lib/api";

type GoogleCredentialResponse = {
  credential?: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (response: GoogleCredentialResponse) => void }) => void;
          renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function LoginScreen() {
  const router = useRouter();
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [googleError, setGoogleError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const completeLogin = useCallback((result: Awaited<ReturnType<typeof loginWithBackend>>) => {
    setCurrentUser(result.user, result.token, result.vendor ?? null);
    window.dispatchEvent(new CustomEvent("ankita:tutorial-auth-success", { detail: { role: result.user.role } }));
    router.push(safeNextPath() ?? homeForRole(result.user.role));
  }, [router, setCurrentUser]);

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current) {
      return;
    }

    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !googleButtonRef.current || !window.google) {
        return;
      }
      googleButtonRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response.credential) {
            setGoogleError("Google did not return a sign-in token.");
            return;
          }
          setIsGoogleSubmitting(true);
          setError("");
          setGoogleError("");
          try {
            const result = await loginWithGoogle({ idToken: response.credential });
            completeLogin(result);
          } catch (errorValue) {
            setGoogleError(errorValue instanceof Error ? errorValue.message : "Google login failed.");
          } finally {
            setIsGoogleSubmitting(false);
          }
        }
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        shape: "rectangular",
        text: "continue_with",
        width: googleButtonRef.current.clientWidth || 320
      });
    };

    if (window.google) {
      renderGoogleButton();
      return () => {
        cancelled = true;
      };
    }

    let script = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", renderGoogleButton);
    return () => {
      cancelled = true;
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, [completeLogin, googleClientId]);

  return (
    <AuthShell title="Log in" description="For shoppers and vendors.">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setIsSubmitting(true);
          setError("");
          try {
            completeLogin(await loginWithBackend({ email, password }));
          } catch (errorValue) {
            setError(errorValue instanceof Error ? errorValue.message : "Login failed.");
          } finally {
            setIsSubmitting(false);
          }
        }}
        className="grid gap-4"
      >
        <div data-tour-id="auth-email-input">
          <AuthField label="Email or phone number">
            <input type="text" inputMode="email" autoCapitalize="none" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className={authInputClass} />
          </AuthField>
        </div>
        <div data-tour-id="auth-password-input">
          <AuthField label="Password">
            <input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={authInputClass} />
          </AuthField>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button data-tour-id="auth-submit-button" type="submit" disabled={isSubmitting} className={buttonStyles("primary", "min-h-12 w-full")}>
          {isSubmitting ? "Logging in…" : "Log in"}
        </button>
      </form>
      <div className="my-5 flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" aria-hidden />
        or
        <span className="h-px flex-1 bg-border" aria-hidden />
      </div>
      <div className="grid gap-3">
        {googleClientId ? <div ref={googleButtonRef} className="flex min-h-11 w-full justify-center" aria-busy={isGoogleSubmitting} /> : null}
        {googleError ? <Notice tone="error">{googleError}</Notice> : null}
        <Link href="/login/otp" className={buttonStyles("secondary", "min-h-12 w-full gap-2")}>
          <Smartphone className="h-4 w-4" aria-hidden />
          Log in with your phone
        </Link>
      </div>
      <AuthFooter>
        <AuthTextLink href="/register" data-tour-id="landing-register-button">New here? Create an account</AuthTextLink>
        <AuthTextLink href="/register?role=vendor">Sell with us</AuthTextLink>
      </AuthFooter>
    </AuthShell>
  );
}
