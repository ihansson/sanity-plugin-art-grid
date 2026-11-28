import { normalisePlacement } from "./layout";
import type {
  ArtGridTileLayout,
  BreakpointName,
  GridPlacement,
  ResolvedPlacement,
} from "./types";

/** An edit the layout editor wants to make. Studio turns these into patches. */
export type LayoutOp =
  | { type: "place"; key: string; breakpoint: BreakpointName; placement: GridPlacement }
  | { type: "reset"; key: string; breakpoint: BreakpointName }
  | { type: "resetBreakpoint"; breakpoint: BreakpointName }
  | { type: "reorder"; keys: string[] }
  | { type: "clearOrder" }
  | { type: "removeOrphans"; keys: string[] };

/** Applies an op to a plain `layout[]` array without mutating it. */
export function applyLayoutOp(
  layout: readonly ArtGridTileLayout[] | undefined,
  op: LayoutOp,
): ArtGridTileLayout[] {
  const entries = [...(layout ?? [])];
  const indexOf = (key: string) => entries.findIndex((e) => e._key === key);
  const upsert = (key: string, update: (entry: ArtGridTileLayout) => ArtGridTileLayout) => {
    const i = indexOf(key);
    if (i === -1) entries.push(update({ _key: key, _type: "artGridTileLayout" }));
    else entries[i] = update(entries[i]!);
  };

  switch (op.type) {
    case "place":
      upsert(op.key, (e) => ({ ...e, [op.breakpoint]: storedPlacement(op.placement) }));
      return entries;
    case "reset": {
      const i = indexOf(op.key);
      if (i !== -1) entries[i] = omit(entries[i]!, op.breakpoint);
      return entries;
    }
    case "resetBreakpoint":
      return entries.map((e) => omit(e, op.breakpoint));
    case "reorder":
      op.keys.forEach((key, order) => upsert(key, (e) => ({ ...e, order })));
      return entries;
    case "clearOrder":
      return entries.map((e) => omit(e, "order"));
    case "removeOrphans":
      return entries.filter((e) => !op.keys.includes(e._key));
  }
}

/** The shape written to the dataset: integers only, default tokens left out. */
export function storedPlacement(placement: GridPlacement): GridPlacement {
  const out: GridPlacement = {
    _type: "artGridPlacement",
    col: Math.round(placement.col),
    row: Math.round(placement.row),
    colSpan: Math.round(placement.colSpan),
    rowSpan: Math.round(placement.rowSpan),
  };
  if (placement.layer) out.layer = Math.round(placement.layer);
  if (placement.align && placement.align !== "stretch") out.align = placement.align;
  if (placement.justify && placement.justify !== "stretch") out.justify = placement.justify;
  return out;
}

/** Moves a placement so its top-left cell is at `col`/`row`, kept inside the grid. */
export function movePlacement(
  placement: ResolvedPlacement,
  col: number,
  row: number,
  columns: number,
): ResolvedPlacement {
  return normalisePlacement({ ...placement, col, row }, columns);
}

/** Resizes a placement so its bottom-right cell is at `colEnd`/`rowEnd`, at least 1×1. */
export function resizePlacement(
  placement: ResolvedPlacement,
  colEnd: number,
  rowEnd: number,
  columns: number,
): ResolvedPlacement {
  return normalisePlacement(
    {
      ...placement,
      colSpan: Math.max(1, Math.min(colEnd, columns) - placement.col + 1),
      rowSpan: Math.max(1, rowEnd - placement.row + 1),
    },
    columns,
  );
}

/** Moves `key` one step earlier (-1) or later (+1) in `order`. */
export function moveInOrder(order: readonly string[], key: string, delta: -1 | 1): string[] {
  const next = [...order];
  const i = next.indexOf(key);
  const j = i + delta;
  if (i === -1 || j < 0 || j >= next.length) return next;
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

function omit<T extends object, K extends keyof T>(obj: T, key: K): T {
  if (!(key in obj)) return obj;
  const copy = { ...obj };
  delete copy[key];
  return copy;
}
