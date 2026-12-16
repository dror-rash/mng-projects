/**
 * Removes personal data and secrets from anything before it is logged.
 *
 * Runs in mng-projects itself, so nothing personal ever reaches Cloud Logging,
 * BigQuery or the model. The triage worker redacts again as a second layer.
 */

export interface RedactOptions {
  /** Extra object keys whose values are always replaced (matched case-insensitively). */
  extraKeys?: string[];
  /** Replace digit runs of this length or longer (IDs, card and account numbers). 0 disables. Default 9. */
  minDigitRun?: number;
  /** Strings longer than this are cut. Default 4000. */
  maxStringLength?: number;
  /** Objects nested deeper than this are replaced. Default 8. */
  maxDepth?: number;
}

const SENSITIVE_KEY =
  /pass(word|wd)?|secret|token|authorization|auth|cookie|session|api[-_]?key|private[-_]?key|credential|e-?mail|phone|mobile|address|ssn|id[-_]?number|teudat|full[-_]?name|first[-_]?name|last[-_]?name|iban|card/i;

// Keys that look sensitive by the pattern above but are safe and useful in logs.
const SAFE_KEYS = new Set(["authenticated", "auth_method", "authmethod", "severity", "user_role", "userrole"]);

const PATTERNS: Array<[RegExp, string]> = [
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g, "[REDACTED_JWT]"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [REDACTED]"],
  [/\b(sk|pk|rk|ghp|gho|ghs|github_pat|xox[abpr])[-_][A-Za-z0-9_-]{10,}\b/g, "[REDACTED_KEY]"],
  [/\bAIza[0-9A-Za-z_-]{30,}\b/g, "[REDACTED_KEY]"],
  // The @ may be URL-encoded once (%40) or twice (%2540), as in a query string.
  [/[A-Za-z0-9._%+-]+(?:@|%(?:25)?40)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]"],
  // Israeli and international phone numbers, with or without separators.
  [/(?:\+972[-\s]?|\b0)(?:[23489]|5\d|7\d)[-\s]?\d{3}[-\s]?\d{4}\b/g, "[REDACTED_PHONE]"],
  [/\+\d{1,3}[-\s]?\d{2,4}[-\s]?\d{3,4}[-\s]?\d{3,4}\b/g, "[REDACTED_PHONE]"],
  // Card-like groups: 4-4-4-4 with spaces or dashes.
  [/\b\d{4}[-\s]\d{4}[-\s]\d{4}[-\s]\d{1,7}\b/g, "[REDACTED_NUM]"],
];

// Record ids. Never personal data, and a group of one can be all digits, so UUIDs are kept whole and the patterns
// run only on the text between them.
const UUID = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;

function redactText(text: string, minDigits: number): string {
  let out = text;
  for (const [pattern, replacement] of PATTERNS) out = out.replace(pattern, replacement);
  if (minDigits > 0) out = out.replace(new RegExp(`\\b\\d{${minDigits},}\\b`, "g"), "[REDACTED_NUM]");
  return out;
}

export function redactString(input: string, options: RedactOptions = {}): string {
  const maxLen = options.maxStringLength ?? 4000;
  const minDigits = options.minDigitRun ?? 9;
  // split() with a capturing group: odd indices are the UUIDs.
  let out = input
    .split(UUID)
    .map((part, i) => (i % 2 === 1 ? part : redactText(part, minDigits)))
    .join("");
  if (out.length > maxLen) out = `${out.slice(0, maxLen)}…[truncated ${out.length - maxLen} chars]`;
  return out;
}

function isSensitiveKey(key: string, extra: string[]): boolean {
  const lower = key.toLowerCase();
  if (SAFE_KEYS.has(lower)) return false;
  if (extra.some((k) => k.toLowerCase() === lower)) return true;
  return SENSITIVE_KEY.test(key);
}

export function redact(value: unknown, options: RedactOptions = {}): unknown {
  const extra = options.extraKeys ?? [];
  const maxDepth = options.maxDepth ?? 8;
  const seen = new WeakSet<object>();

  const walk = (v: unknown, depth: number): unknown => {
    if (v === null || v === undefined) return v;
    if (typeof v === "string") return redactString(v, options);
    if (typeof v === "number" || typeof v === "boolean") return v;
    if (typeof v === "bigint") return v.toString();
    if (typeof v === "function" || typeof v === "symbol") return undefined;
    if (v instanceof Date) return v.toISOString();
    if (v instanceof Error) {
      return { name: v.name, message: redactString(v.message, options), stack: v.stack ? redactString(v.stack, options) : undefined };
    }
    if (typeof v !== "object") return String(v);
    if (seen.has(v)) return "[Circular]";
    if (depth >= maxDepth) return "[MaxDepth]";
    seen.add(v);
    if (Array.isArray(v)) return v.slice(0, 100).map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      out[k] = isSensitiveKey(k, extra) ? "[REDACTED]" : walk(val, depth + 1);
    }
    return out;
  };

  return walk(value, 0);
}
