const LABEL_FIELDS = ["title", "heading", "name", "label", "caption", "quote", "text", "alt"];

/** Picks a readable label from common string, Portable Text, or image alt fields on a tile. */
export function guessTileLabel(tile: Record<string, unknown>): string | undefined {
  for (const field of LABEL_FIELDS) {
    const value = tile[field];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  for (const value of Object.values(tile)) {
    const pt = portableTextPreview(value);
    if (pt) return pt;
    if (value && typeof value === "object" && "alt" in value) {
      const alt = (value as { alt?: unknown }).alt;
      if (typeof alt === "string" && alt.trim()) return alt.trim();
    }
  }
  return undefined;
}

function portableTextPreview(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  for (const block of value) {
    if (!block || typeof block !== "object") continue;
    const b = block as { _type?: unknown; children?: unknown };
    if (b._type !== "block" || !Array.isArray(b.children)) continue;
    const text = b.children
      .map((child) =>
        child && typeof child === "object" ? (child as { text?: unknown }).text : "",
      )
      .filter((t): t is string => typeof t === "string")
      .join("")
      .trim();
    if (text) return text;
  }
  return undefined;
}

const IMAGE_REF = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/;

/** Builds a small CDN thumbnail URL for the first image asset found on a tile. */
export function tileThumbnail(
  tile: Record<string, unknown>,
  projectId: string,
  dataset: string,
): string | undefined {
  if (!projectId || !dataset) return undefined;
  const candidates: unknown[] = [tile];
  for (const value of Object.values(tile)) {
    if (Array.isArray(value)) candidates.push(...value);
    else candidates.push(value);
  }
  for (const candidate of candidates) {
    const ref = (candidate as { asset?: { _ref?: unknown } } | null)?.asset?._ref;
    const match = typeof ref === "string" ? IMAGE_REF.exec(ref) : null;
    if (match) {
      const [, id, size, ext] = match;
      return `https://cdn.sanity.io/images/${projectId}/${dataset}/${id}-${size}.${ext}?w=480&fit=max&auto=format`;
    }
  }
  return undefined;
}
