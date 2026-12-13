import { useState, useEffect, useRef, type FormEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { request, ApiError } from "@/api/client";
import { useAuth } from "./AuthProvider";

type Field = "name" | "email" | "password";
type Errors = Partial<Record<Field, string>>;
const labels = { name: "Name", email: "Email", password: "Password" };

export function AuthPage({ mode }: { mode: "register" | "login" }) {
  const register = mode === "register";
  const title = register ? "Create account" : "Log in";
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const issues: Errors = {};

    if (register && (!name || [...name].length > 100))
      issues.name = "Enter a name of up to 100 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      issues.email = "Enter a valid email address.";
    if (!password) issues.password = "Enter your password.";
    else if (register && [...password].length < 8)
      issues.password = "Use at least 8 characters.";
    else if (new TextEncoder().encode(password).length > 72)
      issues.password = "Password exceeds the 72-byte limit.";

    setErrors(issues);
    setMessage("");

    const first = Object.keys(issues)[0];
    if (first) {
      form.querySelector<HTMLInputElement>(`#${first}`)?.focus();
      return;
    }

    const controller = new AbortController();
    active.current = controller;
    const options = { method: "POST", signal: controller.signal };
    setPending(true);

    try {
      if (register) {
        await request("/auth/register", {
          ...options,
          body: { name, email, password },
        });
        if (!controller.signal.aborted) navigate("/login", { replace: true });
      } else {
        const { token } = await request<{ token: string }>("/auth/login", {
          ...options,
          body: { email, password },
        });
        if (!controller.signal.aborted) startSession(token);
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(
          error instanceof ApiError
            ? error.message
            : "Unable to complete your request. Please try again.",
        );
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function field(key: Field) {
    const hint = register && key === "password";
    return (
      <div>
        <label className="block text-sm font-semibold mb-2" htmlFor={key}>
          {labels[key]}
        </label>
        <input
          id={key}
          name={key}
          required
          type={key === "name" ? "text" : key}
          autoComplete={
            key === "password"
              ? register
                ? "new-password"
                : "current-password"
              : key
          }
          aria-invalid={!!errors[key]}
          aria-describedby={
            errors[key] ? key + "-error" : hint ? "password-hint" : undefined
          }
          className="w-full rounded-xl border border-primary/35 bg-surface px-4 py-3 aria-invalid:border-red-700"
        />
        {errors[key] ? (
          <p className="mt-1 text-sm text-red-800" id={key + "-error"}>
            {errors[key]}
          </p>
        ) : (
          hint && (
            <p className="mt-1 text-sm text-primary" id="password-hint">
              Use at least 8 characters.
            </p>
          )
        )}
      </div>
    );
  }

  return (
    <section className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-2 md:gap-14 lg:gap-24">
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-[clamp(2.1rem,4vw,3.5rem)]">{title}</h1>
        <form className="mt-7 space-y-5" onSubmit={submit} noValidate>
          {register && field("name")}
          {field("email")}
          {field("password")}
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
            {pending ? (register ? "Creating account…" : "Logging in…") : title}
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
