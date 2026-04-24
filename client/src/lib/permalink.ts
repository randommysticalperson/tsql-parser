/**
 * Permalink utility for T-SQL Parser
 *
 * Encodes SQL + SQL Server version into a URL hash fragment so queries can be
 * shared as direct links. Uses base64url encoding with a simple JSON envelope.
 *
 * Format: #v1/<base64url(JSON)>
 * JSON: { sql: string, version: string }
 *
 * We deliberately avoid compression libraries to keep the bundle lean — the
 * base64url representation is compact enough for typical SQL snippets, and
 * modern browsers handle long URLs gracefully.
 */

export interface PermalinkState {
  sql: string;
  version: string;
}

const HASH_PREFIX = "v1/";

/** Encode a state object into a URL hash string (without the leading #). */
export function encodePermalink(state: PermalinkState): string {
  const json = JSON.stringify({ sql: state.sql, version: state.version });
  // btoa works on UTF-8 strings in modern browsers; use TextEncoder for safety
  const bytes = new TextEncoder().encode(json);
  // Convert Uint8Array to binary string for btoa
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  const b64 = btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return HASH_PREFIX + b64;
}

/** Decode a URL hash string (without the leading #) back to a state object.
 *  Returns null if the hash is missing, malformed, or from an unknown version.
 */
export function decodePermalink(hash: string): PermalinkState | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  const b64 = hash.slice(HASH_PREFIX.length);
  if (!b64) return null;
  try {
    // Restore standard base64 padding
    const padded = b64.replace(/-/g, "+").replace(/_/g, "/");
    const padding = (4 - (padded.length % 4)) % 4;
    const b64Padded = padded + "=".repeat(padding);
    const binary = atob(b64Padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.sql === "string" &&
      typeof parsed.version === "string"
    ) {
      return { sql: parsed.sql, version: parsed.version };
    }
    return null;
  } catch {
    return null;
  }
}

/** Read the current URL hash and attempt to decode a permalink state. */
export function readPermalinkFromUrl(): PermalinkState | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.slice(1); // strip leading #
  return decodePermalink(hash);
}

/** Push a new permalink state into the URL hash, creating a new browser history
 *  entry so the user can navigate back/forward between parsed queries.
 */
export function writePermalinkToUrl(state: PermalinkState): void {
  if (typeof window === "undefined") return;
  const encoded = encodePermalink(state);
  const newUrl = `${window.location.pathname}${window.location.search}#${encoded}`;
  // Only push a new entry if the hash actually changed to avoid duplicate entries
  if (window.location.hash !== `#${encoded}`) {
    window.history.pushState(null, "", newUrl);
  }
}

/** Build the full shareable URL for a given state. */
export function buildShareUrl(state: PermalinkState): string {
  if (typeof window === "undefined") return "";
  const encoded = encodePermalink(state);
  return `${window.location.origin}${window.location.pathname}#${encoded}`;
}
