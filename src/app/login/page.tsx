"use client";

/**
 * /login — sign-in, and the "choose a new password" step of an expired password.
 */

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Wrench } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { describeError, splitFieldErrors } from "@/lib/api/error-ui";
import type { ApiError } from "@/lib/api/problem";
import { safeNext } from "@/lib/auth/next-path";
import { useSession } from "@/lib/auth/session";
import { PREF_LANGUAGE, usePref } from "@/lib/preferences";

import styles from "./page.module.css";

const languages = [
  { code: "en", name: "English", flag: "🇺🇸" },
  { code: "th", name: "ไทย", flag: "🇹🇭" },
  { code: "vi", name: "Tiếng Việt", flag: "🇻🇳" },
];

const SIGN_IN_FIELDS = ["email", "password"];
const NEW_PASSWORD_FIELDS = ["email", "currentPassword", "newPassword", "confirmPassword"];

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <span className="gecko-field-error" role="alert">
      {message}
    </span>
  ) : null;
}

function Login() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { status, signIn, signInWithNewPassword } = useSession();
  const [renewing, setRenewing] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [language, setLanguage] = usePref(PREF_LANGUAGE, "en");

  const currentLanguage = languages.find((l) => l.code === language) || languages[0];
  const { fields, form } = error
    ? splitFieldErrors(error, renewing ? NEW_PASSWORD_FIELDS : SIGN_IN_FIELDS)
    : { fields: {} as Record<string, string>, form: [] };
  // Messages that all sit beside their fields need no alert.
  const alertLines = !error
    ? []
    : Object.keys(fields).length > 0
      ? form
      : // A 403 here is about the account, so the server's own words say more than "no permission".
        [(error.status === 403 && error.title) || describeError(error).title, error.detail, ...form, error.reference];

  useEffect(() => {
    if (status === "authenticated") router.replace(next);
  }, [status, next, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setError(null);
    setIsLoading(true);
    const login = email.trim();
    const outcome = renewing
      ? await signInWithNewPassword({ email: login, currentPassword: password, newPassword, confirmPassword })
      : await signIn({ email: login, password });
    setIsLoading(false);
    if (outcome.ok) return;
    if (!renewing && outcome.error.code === "password_change_required") setRenewing(true);
    else setError(outcome.error);
  };

  const backToSignIn = () => {
    setRenewing(false);
    setError(null);
    setPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  return (
    <div className={styles.root}>
      {/* Left Panel - Branding (Desktop Only) */}
      <div className={styles.leftPane}>
        <div>
          <div className={styles.brand}>
            <Wrench size={40} />
            <span className={styles.brandName}>Gecko M&amp;R</span>
          </div>
          <p className={styles.tagline}>Equipment M&amp;R Made Simple</p>
        </div>

        <div className={styles.decoration}>
          <div className={styles.decorationCircle} />
        </div>
      </div>

      {/* Right Panel - Form */}
      <div className={styles.rightPane}>
        <div className={styles.formContainer}>
          {/* Mobile Logo */}
          <div className={styles.mobileLogo}>
            <Wrench size={32} className={styles.brandIcon} />
            <span className={styles.brandMobile}>Gecko M&amp;R</span>
          </div>

          {/* Header */}
          <div className={styles.header}>
            <h1 className={styles.headerTitle}>{renewing ? "Choose a new password" : "Welcome back"}</h1>
            <p className={styles.headerSubtitle}>
              {renewing ? "Your password has expired. Use 6 to 18 characters." : "Sign in to your account"}
            </p>
          </div>

          {/* Error Message */}
          {alertLines.some(Boolean) && (
            <div className="gecko-alert gecko-alert-error mb-6" role="alert">
              <div>
                {alertLines.filter(Boolean).map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            <div className="gecko-field">
              <label htmlFor="email" className="gecko-field-label">E-mail or user name</label>
              <input
                id="email"
                type="text"
                className="gecko-input gecko-input-lg"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                readOnly={renewing}
              />
              <FieldError message={fields.email} />
            </div>

            <div className="gecko-field">
              <label htmlFor="password" className="gecko-field-label">{renewing ? "Current password" : "Password"}</label>
              <div className="gecko-input-wrap">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  className="gecko-input gecko-input-lg"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="gecko-input-affix"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} size={20} />
                </button>
              </div>
              <FieldError message={fields.password ?? fields.currentPassword} />
            </div>

            {renewing &&
              (
                [
                  ["newPassword", "New password", newPassword, setNewPassword],
                  ["confirmPassword", "Confirm new password", confirmPassword, setConfirmPassword],
                ] as const
              ).map(([id, label, value, setValue]) => (
                <div className="gecko-field" key={id}>
                  <label htmlFor={id} className="gecko-field-label">{label}</label>
                  <input
                    id={id}
                    type={showPassword ? "text" : "password"}
                    className="gecko-input gecko-input-lg"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    required
                    maxLength={18}
                    autoComplete="new-password"
                    aria-invalid={!!fields[id]}
                  />
                  <FieldError message={fields[id]} />
                </div>
              ))}

            {!renewing && (
              <div className="flex items-center justify-end">
                <Link href="/forgot-password" className="gecko-btn-link">
                  Forgot password?
                </Link>
              </div>
            )}

            <button
              type="submit"
              className="gecko-btn gecko-btn-primary gecko-btn-sm gecko-btn-block"
              disabled={isLoading}
            >
              {isLoading && (
                <span
                  className="gecko-spinner gecko-spinner-sm gecko-spinner-white"
                  aria-hidden="true"
                />
              )}
              {isLoading ? "Signing in…" : renewing ? "Save and sign in" : "Sign In"}
            </button>

            {renewing && (
              <button
                type="button"
                className="gecko-btn gecko-btn-ghost gecko-btn-sm gecko-btn-block"
                disabled={isLoading}
                onClick={backToSignIn}
              >
                Back to sign in
              </button>
            )}
          </form>

          <p className={styles.noAccount}>
            Don&apos;t have an account?{" "}
            <span className={styles.noAccountLink}>Contact your administrator</span>
          </p>

          {/* Language Selector */}
          <div className={styles.langWrap}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={`gecko-btn gecko-btn-ghost gecko-btn-sm ${styles.langTrigger}`}
                >
                  <Icon name="globe" size={16} />
                  {currentLanguage.flag} {currentLanguage.name}
                  <Icon name="chevronDown" size={16} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center">
                {languages.map((lang) => (
                  <DropdownMenuItem
                    key={lang.code}
                    onClick={() => setLanguage(lang.code)}
                  >
                    <span>{lang.flag}</span>
                    {lang.name}
                    {language === lang.code && <Icon name="check" size={16} />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </div>
  );
}
