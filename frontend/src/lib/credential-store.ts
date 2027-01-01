/**
 * Stores signed-in email/password credentials in Chrome's native Password Manager
 * when the browser Credential Management API is available.
 */
export async function saveBrowserCredential(
  email: string,
  password: string,
  displayName?: string,
): Promise<void> {
  if (typeof window === "undefined") return;
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) return;

  try {
    const win = window as unknown as {
      PasswordCredential?: new (data: {
        id: string;
        password: string;
        name?: string;
      }) => Credential;
    };
    if (
      typeof win.PasswordCredential === "function" &&
      typeof navigator !== "undefined" &&
      navigator.credentials &&
      typeof navigator.credentials.store === "function"
    ) {
      const cred = new win.PasswordCredential({
        id: cleanEmail,
        password,
        name: displayName?.trim() || cleanEmail,
      });
      await navigator.credentials.store(cred);
    }
  } catch {
    // Best-effort only: some embedded/extension contexts restrict Credential Management API.
  }
}
