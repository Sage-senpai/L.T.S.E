// Token symbol/name come from on-chain metadata that anyone can set to
// arbitrary text (including very long strings used as ad spam) — always
// truncate before rendering.
const MAX_DISPLAY_LENGTH = 24;

export function truncateDisplay(text: string | null | undefined, max = MAX_DISPLAY_LENGTH): string | null {
  if (!text) return null;
  return text.length > max ? text.slice(0, max) + "…" : text;
}
