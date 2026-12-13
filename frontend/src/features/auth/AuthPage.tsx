import { useState, useEffect, useRef, type SubmitEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { request, ApiError } from "@/api/client";
import { useAuth } from "./AuthProvider";

type Field = "name" | "email" | "password";
type Errors = Partial<Record<Field, string>>;
const labels = { name: "Name", email: "Email", password: "Password" };

type AuthMode = "register" | "login";
type FormValues = Record<Field, string>;

const MAX_NAME_LENGTH = 100;
const MIN_REGISTRATION_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const passwordHint = `Use at least ${MIN_REGISTRATION_PASSWORD_LENGTH} characters.`;

function readFormValues(form: HTMLFormElement): FormValues {
  const data = new FormData(form);
  return {
    name: String(data.get("name") ?? "").trim(),
    email: String(data.get("email") ?? "").trim(),
    password: String(data.get("password") ?? ""),
  };
}

function validateForm(
  { name, email, password }: FormValues,
  mode: AuthMode,
): Errors {
  const issues: Errors = {};
  const register = mode === "register";

  if (register && (!name || [...name].length > MAX_NAME_LENGTH)) {
    issues.name = `Enter a name of up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    issues.email = "Enter a valid email address.";
  }
  if (!password) {
    issues.password = "Enter your password.";
  } else if (
    register &&
    [...password].length < MIN_REGISTRATION_PASSWORD_LENGTH
  ) {
    issues.password = passwordHint;
  } else if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    issues.password = `Password exceeds the ${MAX_PASSWORD_BYTES}-byte limit.`;
  }

  return issues;
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const register = mode === "register";
  const title = register ? "Create account" : "Log in";
  const pendingTitle = register ? "Creating account…" : "Logging in…";
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function registerAccount(values: FormValues, signal: AbortSignal) {
    await request("/auth/register", { method: "POST", body: values, signal });
    if (!signal.aborted) navigate("/login", { replace: true });
  }

  async function logIn({ email, password }: FormValues, signal: AbortSignal) {
    const { token } = await request<{ token: string }>("/auth/login", {
      method: "POST",
      body: { email, password },
      signal,
    });
    if (!signal.aborted) startSession(token);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const values = readFormValues(form);
    const issues = validateForm(values, mode);
    setErrors(issues);
    setMessage("");

    const first = Object.keys(issues)[0];
    if (first) {
      form.querySelector<HTMLInputElement>(`#${first}`)?.focus();
      return;
    }

    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setPending(true);

    try {
      if (register) await registerAccount(values, signal);
      else await logIn(values, signal);
    } catch (error) {
      if (signal.aborted) return;
      setMessage(
        error instanceof ApiError
          ? error.message
          : "Unable to complete your request. Please try again.",
      );
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }

  return (
    <section className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-2 md:gap-14 lg:gap-24">
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-[clamp(2.1rem,4vw,3.5rem)]">{title}</h1>
        <form className="mt-7 space-y-5" onSubmit={submit} noValidate>
          {register && <AuthField name="name" error={errors.name} />}
          <AuthField name="email" error={errors.email} />
          <AuthField
            name="password"
            error={errors.password}
            register={register}
          />
          {message && (
            <p role="alert" className="text-red-800">
              {message}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="flex w-full cursor-pointer items-center justify-between rounded-full bg-primary py-2 pr-2 pl-6 font-semibold text-white disabled:cursor-wait disabled:opacity-70 hover:bg-ink"
          >
            {pending ? pendingTitle : title}
            <ArrowUpRight
              aria-hidden
              className="size-10 rounded-full bg-accent p-2 text-primary"
            />
          </button>
        </form>

        <p className="mt-6 text-sm">
          {register ? "Already have an account?" : "New here?"}{" "}
          <Link
            className="font-bold text-primary underline underline-offset-4"
            to={register ? "/login" : "/register"}
          >
            {register ? "Log in" : "Create account"}
          </Link>
        </p>
      </div>

      <TicketArtworkIcon />
    </section>
  );
}

type AuthFieldProps = {
  name: Field;
  error?: string;
  register?: boolean;
};

function AuthField({ name, error, register }: AuthFieldProps) {
  const passwordAutocomplete = register ? "new-password" : "current-password";
  const autoComplete = name === "password" ? passwordAutocomplete : name;
  const showHint = register && name === "password" && !error;
  let descriptionId;
  if (error) descriptionId = name + "-error";
  else if (showHint) descriptionId = "password-hint";

  return (
    <div>
      <label className="block text-sm font-semibold mb-2" htmlFor={name}>
        {labels[name]}
      </label>
      <input
        id={name}
        name={name}
        required
        type={name === "name" ? "text" : name}
        autoComplete={autoComplete}
        aria-invalid={!!error}
        aria-describedby={descriptionId}
        className="w-full rounded-xl border border-primary/35 bg-surface px-4 py-3 aria-invalid:border-red-700"
      />
      {error && (
        <p className="mt-1 text-sm text-red-800" id={descriptionId}>
          {error}
        </p>
      )}
      {showHint && (
        <p className="mt-1 text-sm text-primary" id={descriptionId}>
          {passwordHint}
        </p>
      )}
    </div>
  );
}

function TicketArtworkIcon() {
  return (
    <svg
      viewBox="0 0 420 480"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className="mx-auto h-28 w-full max-w-md rounded-3xl bg-mint text-primary md:h-auto"
    >
      <circle cx="210" cy="240" r="184" fill="currentColor" />
      {[60, 80, 100, 120, 140, 160].map((r) => (
        <circle
          key={r}
          cx="210"
          cy="240"
          r={r}
          fill="none"
          className="stroke-mint/50"
        />
      ))}
      <g transform="rotate(-24 210 240)">
        <path
          d="M52 166H368V222a18 18 0 0 0 0 36V314H52V258a18 18 0 0 0 0-36Z"
          className="fill-accent"
        />
        <path
          d="M284 166V314"
          stroke="currentColor"
          strokeWidth="3"
          strokeDasharray="7 6"
        />
        <path
          d="M168 174Q170 238 242 240Q170 242 168 306Q166 242 94 240Q166 238 168 174"
          fill="currentColor"
        />
        <path
          d="M306 198h38m-38 8h38m-38 16h38m-38 8h38m-38 8h38m-38 16h38m-38 12h38m-38 8h38m-38 8h38"
          stroke="currentColor"
          strokeWidth="4"
        />
      </g>
    </svg>
  );
}
