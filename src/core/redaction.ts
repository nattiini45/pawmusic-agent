export function redactSecrets(text: string, secret?: string): string {
  let redacted = text;
  const configured = secret?.trim();
  if (configured) redacted = redacted.split(configured).join("[redacted]");
  return redacted
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\bgh[opusr]_[A-Za-z0-9]{20,}\b/g, "[redacted-github-token]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[redacted-api-key]");
}
