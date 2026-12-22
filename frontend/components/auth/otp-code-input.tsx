"use client";

import { AuthField } from "@/components/auth/auth-shell";

export function OtpCodeInput({ value, onChange, label = "6-digit code" }: { value: string; onChange: (value: string) => void; label?: string }) {
  return (
    <AuthField label={label}>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        className="app-input min-h-14 w-full px-4 text-center text-2xl font-bold tabular-nums tracking-[0.4em] text-foreground"
      />
    </AuthField>
  );
}
