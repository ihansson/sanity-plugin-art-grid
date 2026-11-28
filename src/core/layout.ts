import {
  ALIGN_TOKENS,
  DEFAULT_COLUMNS,
  type AlignToken,
  type ArtGridTileLayout,
  type ArtGridValue,
  type BreakpointName,
  type ColumnCounts,
  type GridPlacement,
  type ResolvedPlacement,
  type ResolvedTile,
} from "./types";

export const MAX_LAYER = 9;
const MAX_ROWS = 500;

export type ResolvedLayout = Record<BreakpointName, ResolvedTile[]>;

export function resolveColumns(columns?: Partial<ColumnCounts>): ColumnCounts {
  return {
    desktop: positiveInt(columns?.desktop, DEFAULT_COLUMNS.desktop),
    tablet: positiveInt(columns?.tablet, DEFAULT_COLUMNS.tablet),
    mobile: positiveInt(columns?.mobile, DEFAULT_COLUMNS.mobile),
  };
}

/** Clamps a stored placement onto a grid with `columns` tracks and fills in default tokens. */
export function normalisePlacement(placement: GridPlacement, columns: number): ResolvedPlacement {
  const colSpan = clamp(int(placement.colSpan, 1), 1, columns);
  return {
    col: clamp(int(placement.col, 1), 1, columns - colSpan + 1),
    row: clamp(int(placement.row, 1), 1, MAX_ROWS),
    colSpan,
    rowSpan: clamp(int(placement.rowSpan, 1), 1, MAX_ROWS),
    layer: clamp(int(placement.layer, 0), 0, MAX_LAYER),
    align: alignToken(placement.align),
    justify: alignToken(placement.justify),
  };
}

export function rectsOverlap(
  a: Pick<ResolvedPlacement, "col" | "row" | "colSpan" | "rowSpan">,
  b: Pick<ResolvedPlacement, "col" | "row" | "colSpan" | "rowSpan">,
): boolean {
  return (
    a.col < b.col + b.colSpan &&
    b.col < a.col + a.colSpan &&
    a.row < b.row + b.rowSpan &&
    b.row < a.row + a.rowSpan
  );
}

/** Number of rows the tiles occupy. */
export function rowCount(tiles: readonly ResolvedTile[]): number {
  return tiles.reduce((max, t) => Math.max(max, t.placement.row + t.placement.rowSpan - 1), 0);
}

/**
 * Resolves a placement for every tile on every breakpoint.
 *
 * Explicit placements are used as stored (clamped to the grid). Missing ones are derived:
 * desktop packs unplaced tiles into free space, tablet scales the desktop layout down,
 * and mobile stacks tiles in reading order (or the editor's manual order).
 * Results are in the same order as `value.tiles`.
 */
export function resolveLayout(
  value: ArtGridValue | null | undefined,
  columns?: Partial<ColumnCounts>,
): ResolvedLayout {
  const cols = resolveColumns(columns);
  const keys = tileKeys(value);
  const layouts = layoutMap(value);

  const desktop = resolveDesktop(keys, layouts, cols.desktop);
  const reading = readingOrder(keys, desktop);
  const tablet = resolveTablet(keys, layouts, desktop, reading, cols);
  const mobile = resolveMobile(keys, layouts, desktop, reading, cols);
  return { desktop, tablet, mobile };
}

/** Tile keys in array order, skipping members without a usable `_key`. */
export function tileKeys(value: ArtGridValue | null | undefined): string[] {
  const seen = new Set<string>();
  for (const tile of value?.tiles ?? []) {
    if (typeof tile?._key === "string" && tile._key) seen.add(tile._key);
  }
  return [...seen];
}

/** Keys in `layout[]` that no longer have a matching tile. */
export function orphanedLayoutKeys(value: ArtGridValue | null | undefined): string[] {
  const keys = new Set(tileKeys(value));
  return (value?.layout ?? []).map((l) => l._key).filter((key) => !keys.has(key));
}

export interface OverlapConflict {
  breakpoint: BreakpointName;
  keys: [string, string];
}

/**
 * Finds overlapping tiles that are not allowed to overlap.
 * `canOverlap` receives both keys and decides whether that pair may share cells.
 */
export function findOverlapConflicts(
  layout: ResolvedLayout,
  canOverlap: (a: string, b: string) => boolean = () => false,
): OverlapConflict[] {
  const conflicts: OverlapConflict[] = [];
  for (const breakpoint of Object.keys(layout) as BreakpointName[]) {
    const tiles = layout[breakpoint];
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i]!;
        const b = tiles[j]!;
        if (rectsOverlap(a.placement, b.placement) && !canOverlap(a.key, b.key)) {
          conflicts.push({ breakpoint, keys: [a.key, b.key] });
        }
      }
    }
  }
  return conflicts;
}

function resolveDesktop(
  keys: string[],
  layouts: Map<string, ArtGridTileLayout>,
  columns: number,
): ResolvedTile[] {
  const placed = explicitTiles(keys, layouts, "desktop", columns);
  const grid = new Occupancy(columns);
  for (const tile of placed.values()) grid.add(tile.key, tile.placement);

  const size = { colSpan: Math.max(1, Math.round(columns / 3)), rowSpan: 2 };
  const cursor = { row: 1, col: 1 };
  for (const key of keys) {
    if (placed.has(key)) continue;
    const spot = grid.findSparse(size, cursor);
    const placement = basePlacement({ ...spot, ...size });
    grid.add(key, placement);
    placed.set(key, { key, placement, auto: true });
    cursor.row = spot.row;
    cursor.col = spot.col + size.colSpan;
  }
  return keys.map((key) => placed.get(key)!);
}

function resolveTablet(
  keys: string[],
  layouts: Map<string, ArtGridTileLayout>,
  desktop: ResolvedTile[],
  reading: string[],
  cols: ColumnCounts,
): ResolvedTile[] {
  const placed = explicitTiles(keys, layouts, "tablet", cols.tablet);
  const desktopByKey = new Map(desktop.map((t) => [t.key, t.placement]));
  // Tiles that deliberately overlap on desktop may keep overlapping once scaled.
  const allowed = (a: string, b: string) =>
    rectsOverlap(desktopByKey.get(a)!, desktopByKey.get(b)!);
  const grid = new Occupancy(cols.tablet, allowed);
  for (const tile of placed.values()) grid.add(tile.key, tile.placement);

  const ratio = cols.tablet / cols.desktop;
  for (const key of reading) {
    if (placed.has(key)) continue;
    const source = desktopByKey.get(key)!;
    const colSpan = clamp(Math.round(source.colSpan * ratio), 1, cols.tablet);
    const preferred = {
      col: clamp(Math.round((source.col - 1) * ratio) + 1, 1, cols.tablet - colSpan + 1),
      row: source.row,
      colSpan,
      rowSpan: source.rowSpan,
    };
    const spot = grid.fits(key, preferred)
      ? preferred
      : { ...preferred, ...grid.findFrom(key, preferred, preferred.row) };
    const placement: ResolvedPlacement = { ...source, ...spot };
    grid.add(key, placement);
    placed.set(key, { key, placement, auto: true });
  }
  return keys.map((key) => placed.get(key)!);
}

function resolveMobile(
  keys: string[],
  layouts: Map<string, ArtGridTileLayout>,
  desktop: ResolvedTile[],
  reading: string[],
  cols: ColumnCounts,
): ResolvedTile[] {
  const placed = explicitTiles(keys, layouts, "mobile", cols.mobile);
  const desktopByKey = new Map(desktop.map((t) => [t.key, t.placement]));
  const grid = new Occupancy(cols.mobile);
  for (const tile of placed.values()) grid.add(tile.key, tile.placement);

  const cursor = { row: 1, col: 1 };
  for (const key of mobileOrder(reading, layouts)) {
    if (placed.has(key)) continue;
    const source = desktopByKey.get(key)!;
    // Small desktop tiles (a quarter of the grid or less) pair up side by side.
    const half = source.colSpan * 4 <= cols.desktop && cols.mobile >= 2;
    const size = {
      colSpan: half ? Math.floor(cols.mobile / 2) : cols.mobile,
      rowSpan: Math.min(source.rowSpan, half ? 2 : 3),
    };
    const spot = grid.findSparse(size, cursor);
    const placement: ResolvedPlacement = { ...source, ...spot, ...size, layer: 0 };
    grid.add(key, placement);
    placed.set(key, { key, placement, auto: true });
    cursor.row = spot.row;
    cursor.col = spot.col + size.colSpan;
  }
  return keys.map((key) => placed.get(key)!);
}

/** The order tiles stack in on mobile: manual `order` first, then desktop reading order. */
export function mobileOrder(
  reading: readonly string[],
  layouts: Map<string, ArtGridTileLayout>,
): string[] {
  const index = new Map(reading.map((key, i) => [key, i]));
  const rank = (key: string) => {
    const order = layouts.get(key)?.order;
    return typeof order === "number" && Number.isFinite(order) ? order : index.get(key)!;
  };
  return [...reading].sort((a, b) => rank(a) - rank(b) || index.get(a)! - index.get(b)!);
}

/** Keys sorted top-to-bottom, left-to-right by their desktop placement. */
export function readingOrder(keys: readonly string[], desktop: readonly ResolvedTile[]): string[] {
  const index = new Map(keys.map((key, i) => [key, i]));
  return [...desktop]
    .sort(
      (a, b) =>
        a.placement.row - b.placement.row ||
        a.placement.col - b.placement.col ||
        index.get(a.key)! - index.get(b.key)!,
    )
    .map((t) => t.key);
}

export function layoutMap(value: ArtGridValue | null | undefined): Map<string, ArtGridTileLayout> {
  const map = new Map<string, ArtGridTileLayout>();
  for (const entry of value?.layout ?? []) {
    if (typeof entry?._key === "string") map.set(entry._key, entry);
  }
  return map;
}

function explicitTiles(
  keys: string[],
  layouts: Map<string, ArtGridTileLayout>,
  breakpoint: BreakpointName,
  columns: number,
): Map<string, ResolvedTile> {
  const placed = new Map<string, ResolvedTile>();
  for (const key of keys) {
    const stored = layouts.get(key)?.[breakpoint];
    if (isPlacement(stored)) {
      placed.set(key, { key, placement: normalisePlacement(stored, columns), auto: false });
    }
  }
  return placed;
}

function isPlacement(value: unknown): value is GridPlacement {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return ["col", "row", "colSpan", "rowSpan"].every((k) => typeof p[k] === "number");
}

type Rect = Pick<ResolvedPlacement, "col" | "row" | "colSpan" | "rowSpan">;
type Size = Pick<ResolvedPlacement, "colSpan" | "rowSpan">;

class Occupancy {
  private readonly rects: Array<{ key: string; rect: Rect }> = [];

  constructor(
    private readonly columns: number,
    private readonly canOverlap: (a: string, b: string) => boolean = () => false,
  ) {}

  add(key: string, rect: Rect) {
    this.rects.push({ key, rect });
  }

  fits(key: string, rect: Rect): boolean {
    if (rect.col < 1 || rect.col + rect.colSpan - 1 > this.columns) return false;
    return this.rects.every(
      (other) => !rectsOverlap(rect, other.rect) || this.canOverlap(key, other.key),
    );
  }

  /** Like CSS Grid's sparse auto-placement: never moves backwards past the cursor. */
  findSparse(size: Size, cursor: { row: number; col: number }): { row: number; col: number } {
    return this.scan("", size, cursor.row, cursor.col);
  }

  findFrom(key: string, size: Size, row: number): { row: number; col: number } {
    return this.scan(key, size, row, 1);
  }

  private scan(key: string, size: Size, startRow: number, startCol: number) {
    const lastCol = this.columns - size.colSpan + 1;
    for (let row = startRow; row < startRow + MAX_ROWS; row++) {
      for (let col = row === startRow ? startCol : 1; col <= lastCol; col++) {
        if (this.fits(key, { row, col, ...size })) return { row, col };
      }
    }
    return { row: startRow + MAX_ROWS, col: 1 };
  }
}

function basePlacement(rect: Rect): ResolvedPlacement {
  return { ...rect, layer: 0, align: "stretch", justify: "stretch" };
}

function alignToken(value: unknown): AlignToken {
  // Visual Editing may append invisible stega characters to strings; tokens are plain a-z.
  const token = typeof value === "string" ? value.replace(/[^a-z]/g, "") : "";
  return ALIGN_TOKENS.includes(token as AlignToken) ? (token as AlignToken) : "stretch";
}

function int(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}

function positiveInt(value: unknown, fallback: number): number {
  const n = int(value, fallback);
  return n >= 1 ? n : fallback;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}
