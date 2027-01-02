import { fastapiFetch, setToken } from "./store.ts";

export interface RegisterAccountInput {
  name: string;
  email: string;
  password: string;
  workspaceName?: string;
  phone?: string;
}

interface RegisterResponse {
  token: string;
  user?: unknown;
  default_workspace?: { id: string; name: string; role: string } | null;
}

export async function registerAccount(
  data: RegisterAccountInput,
): Promise<{ token: string }> {
  const res = await fastapiFetch<RegisterResponse>("/auth/register", {
    method: "POST",
    auth: false,
    body: {
      name: data.name || data.email.split("@")[0] || "Owner",
      email: data.email,
      password: data.password,
      workspace_name:
        data.workspaceName === undefined
          ? `${data.name || "My"} Workspace`
          : data.workspaceName,
    },
  });

  const phone = data.phone?.trim();
  const workspaceId = res.default_workspace?.id;
  if (phone && workspaceId) {
    setToken(res.token);
    try {
      await fastapiFetch(
        `/workspaces/${encodeURIComponent(workspaceId)}/members/phone`,
        {
          method: "PATCH",
          body: { phone_number: phone },
        },
      );
    } catch {
      // Account exists; phone number can be filled in later.
    }
  }

  return { token: res.token };
}

export function signInErrorMessage(
  err: unknown,
  mode: "signIn" | "signUp" | "admin",
): string {
  const message = err instanceof Error ? err.message : "";
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? (err as { status?: unknown }).status
      : undefined;

  if (message.includes("already exists")) {
    return "Email ini sudah terdaftar. Silakan masuk.";
  }

  if (
    message.includes("InvalidAccountId") ||
    message.includes("InvalidSecret") ||
    message.includes("Invalid credentials") ||
    message.includes("Invalid email or password")
  ) {
    return mode === "admin"
      ? "Incorrect admin email or password."
      : "Email atau kata sandi salah.";
  }

  if (status === 429 && message) {
    return message;
  }

  if (typeof status !== "number" || !Number.isFinite(status)) {
    return "Server tidak bisa dihubungi. Periksa internet Anda, lalu coba lagi.";
  }

  return mode === "signUp"
    ? "Akun belum bisa dibuat. Periksa isian Anda, lalu coba lagi."
    : "Belum bisa masuk. Periksa email dan kata sandi Anda.";
}
