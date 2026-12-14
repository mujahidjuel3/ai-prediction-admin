const ACCOUNT_ROUTES = ["accept-invitation", "reset-password", "verify-email", "confirm-email"];

/** Reads the single-use account token from an invitation or recovery URL. */
export function invitationTokenFromUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url, "https://admin.academicsentinel.live");
  } catch {
    return "";
  }
  const fromQuery = normalizeToken(parsed.searchParams.get("token"));
  if (fromQuery) return fromQuery;
  const hash = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash;
  if (hash.includes("=")) {
    const fromHash = normalizeToken(new URLSearchParams(hash.replace(/^\?/, "")).get("token"));
    if (fromHash) return fromHash;
  }
  const parts = parsed.pathname.split("/").filter(Boolean).map(decodeSegment);
  for (let index = 0; index < parts.length; index += 1) {
    if (!ACCOUNT_ROUTES.includes(parts[index])) continue;
    const fromPath = normalizeToken(parts[index + 1] ?? "");
    if (fromPath) return fromPath;
  }
  return "";
}

function normalizeToken(value: string | null | undefined): string {
  const token = (value ?? "").trim();
  return token.length >= 20 ? token : "";
}

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
