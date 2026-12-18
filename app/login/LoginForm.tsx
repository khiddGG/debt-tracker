"use client";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FieldError } from "@/components/forms/FieldError";

export default function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get("next") || "/dashboard";
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = "Email address is required.";
    if (!password) errors.password = "Password is required.";
    setFieldErrors(errors);
    if (errors.email) {
      emailRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordRef.current?.focus();
      return;
    }

    setError(null);
    setLoading(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (signInError) {
      setError("Invalid email or password.");
      passwordRef.current?.focus();
      return;
    }
    router.push(next);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {error ? <div className="alert alert-danger mb-3" role="alert">{error}</div> : null}
      <div className="mb-3">
        <label className="form-label required" htmlFor="email">Email address</label>
        <input ref={emailRef} id="email" className="form-control" type="email" inputMode="email" autoComplete="email" autoFocus required aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "email-error" : undefined} value={email} onChange={(event) => setEmail(event.target.value)} />
        <FieldError id="email-error" message={fieldErrors.email} />
      </div>
      <div className="mb-4">
        <label className="form-label required" htmlFor="password">Password</label>
        <input ref={passwordRef} id="password" className="form-control" type="password" autoComplete="current-password" required aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? "password-error" : undefined} value={password} onChange={(event) => setPassword(event.target.value)} />
        <FieldError id="password-error" message={fieldErrors.password} />
      </div>
      <button type="submit" className="btn btn-primary w-100" disabled={loading}>
        {loading ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
