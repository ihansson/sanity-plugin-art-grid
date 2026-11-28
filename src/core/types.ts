export type BreakpointName = "desktop" | "tablet" | "mobile";

/** Breakpoints from widest to narrowest. Narrower breakpoints derive from wider ones. */
export const BREAKPOINTS: readonly BreakpointName[] = ["desktop", "tablet", "mobile"];

/** Self-alignment tokens. They map onto CSS `align-self` and `justify-self`. */
export type AlignToken = "stretch" | "start" | "center" | "end";

export const ALIGN_TOKENS: readonly AlignToken[] = ["stretch", "start", "center", "end"];

/** Where a tile sits on one breakpoint's grid. Columns and rows are 1-based. */
export interface GridPlacement {
  _type?: "artGridPlacement";
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  /** Stacking order for overlapping tiles. Higher sits on top. Defaults to 0. */
  layer?: number;
  /** Vertical alignment inside the grid area. Defaults to `stretch`. */
  align?: AlignToken;
  /** Horizontal alignment inside the grid area. Defaults to `stretch`. */
  justify?: AlignToken;
}

/**
 * Layout for one tile, stored in `layout[]` under the same `_key` as the tile in `tiles[]`.
 * A missing breakpoint means "derive it automatically".
 */
export interface ArtGridTileLayout {
  _key: string;
  _type?: "artGridTileLayout";
  desktop?: GridPlacement;
  tablet?: GridPlacement;
  mobile?: GridPlacement;
  /** Manual position in the auto-stacked mobile order. Lower comes first. */
  order?: number;
}

/** Any Sanity array member: an inline object or a reference. */
export interface ArtGridTileBase {
  _key: string;
  _type: string;
}

/** The value stored by the `artGrid` field. */
export interface ArtGridValue<Tile extends ArtGridTileBase = ArtGridTileBase> {
  _type?: string;
  tiles?: Tile[];
  layout?: ArtGridTileLayout[];
}

export type ColumnCounts = Record<BreakpointName, number>;

export const DEFAULT_COLUMNS: ColumnCounts = { desktop: 12, tablet: 8, mobile: 4 };

/** A placement with every optional token filled in, ready to render. */
export interface ResolvedPlacement {
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  layer: number;
  align: AlignToken;
  justify: AlignToken;
}

export interface ResolvedTile {
  key: string;
  placement: ResolvedPlacement;
  /** True when the placement was derived rather than set by an editor. */
  auto: boolean;
}
