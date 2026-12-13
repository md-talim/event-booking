export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  token?: string;
};

export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");
  const { token, body, ...init } = options;
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${base}/${path.replace(/^\/+/, "")}`, {
    ...init,
    headers,
    body: JSON.stringify(body),
  }).catch((cause: unknown) => {
    if (init.signal?.aborted) throw cause;
    throw new Error("Unable to reach the server", { cause });
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      typeof data?.error === "string"
        ? data.error
        : `Request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
