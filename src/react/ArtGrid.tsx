import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { resolveColumns, resolveLayout } from "../core/layout";
import type {
  ArtGridTileBase,
  ArtGridValue,
  BreakpointName,
  ColumnCounts,
  ResolvedPlacement,
} from "../core/types";

/** Minimum container widths, in pixels, where the tablet and desktop grids take over. */
export interface ArtGridBreakpoints {
  tablet: number;
  desktop: number;
}

export const DEFAULT_BREAKPOINTS: ArtGridBreakpoints = { tablet: 640, desktop: 1024 };

export interface ArtGridTileInfo {
  key: string;
  index: number;
  placements: Record<BreakpointName, ResolvedPlacement>;
}

export interface ArtGridProps<Tile extends ArtGridTileBase = ArtGridTileBase> extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "children"
> {
  value: ArtGridValue<Tile> | null | undefined;
  /** Renders a tile's content. The wrapper that places it on the grid is handled for you. */
  renderTile: (tile: Tile, info: ArtGridTileInfo) => ReactNode;
  /** Must match the plugin's `columns` option. Defaults to 12 / 8 / 4. */
  columns?: Partial<ColumnCounts>;
  breakpoints?: Partial<ArtGridBreakpoints>;
  /** Minimum height of one row track, as a CSS length. Rows grow to fit content. */
  rowHeight?: string;
  /** Gap between tracks, as a CSS length. */
  gap?: string;
  tileClassName?: string;
}

const SHORT: Record<BreakpointName, string> = { desktop: "d", tablet: "t", mobile: "m" };

/**
 * Renders an art grid with CSS Grid. Layout switches with container queries, so the
 * grid adapts to the space it's given rather than the viewport. No hooks: safe to use
 * in React Server Components.
 */
export function ArtGrid<Tile extends ArtGridTileBase>({
  value,
  renderTile,
  columns,
  breakpoints,
  rowHeight = "5rem",
  gap = "1rem",
  className,
  tileClassName,
  style,
  ...rest
}: ArtGridProps<Tile>) {
  const cols = resolveColumns(columns);
  const bps = { ...DEFAULT_BREAKPOINTS, ...breakpoints };
  const layout = resolveLayout(value, cols);
  const scope = `art-grid-${cols.desktop}-${cols.tablet}-${cols.mobile}-${bps.tablet}-${bps.desktop}`;
  const tiles = new Map((value?.tiles ?? []).map((tile) => [tile?._key, tile]));

  const rootStyle = {
    ...style,
    "--art-grid-row": rowHeight,
    "--art-grid-gap": gap,
  } as CSSProperties;

  return (
    <div {...rest} className={join(scope, className)} style={rootStyle}>
      <style>{artGridCss(scope, cols, bps)}</style>
      <div className="art-grid__grid">
        {layout.desktop.map(({ key }, index) => {
          const tile = tiles.get(key);
          if (!tile) return null;
          const placements = {
            desktop: layout.desktop[index]!.placement,
            tablet: layout.tablet[index]!.placement,
            mobile: layout.mobile[index]!.placement,
          };
          return (
            <div
              key={key}
              className={join("art-grid__tile", tileClassName)}
              data-tile-type={tile._type}
              style={placementVars(placements)}
            >
              {renderTile(tile, { key, index, placements })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function placementVars(placements: Record<BreakpointName, ResolvedPlacement>): CSSProperties {
  const vars: Record<string, string | number> = {};
  for (const bp of Object.keys(placements) as BreakpointName[]) {
    const p = placements[bp];
    const s = SHORT[bp];
    vars[`--ag-${s}-area`] = `${p.row} / ${p.col} / span ${p.rowSpan} / span ${p.colSpan}`;
    vars[`--ag-${s}-z`] = p.layer;
    vars[`--ag-${s}-align`] = p.align;
    vars[`--ag-${s}-justify`] = p.justify;
  }
  return vars as CSSProperties;
}

/** The stylesheet for one column/breakpoint configuration. Exported for custom renderers. */
export function artGridCss(scope: string, cols: ColumnCounts, bps: ArtGridBreakpoints): string {
  const tile = (s: string) =>
    `grid-area:var(--ag-${s}-area);z-index:var(--ag-${s}-z);` +
    `align-self:var(--ag-${s}-align);justify-self:var(--ag-${s}-justify)`;
  const at = (bp: Exclude<BreakpointName, "mobile">) =>
    `@container (min-width:${bps[bp]}px){` +
    `.${scope} .art-grid__grid{--ag-cols:${cols[bp]}}` +
    `.${scope} .art-grid__tile{${tile(SHORT[bp])}}}`;

  return (
    `.${scope}{container-type:inline-size}` +
    `.${scope} .art-grid__grid{--ag-cols:${cols.mobile};display:grid;` +
    `grid-template-columns:repeat(var(--ag-cols),minmax(0,1fr));` +
    `grid-auto-rows:minmax(var(--art-grid-row),auto);gap:var(--art-grid-gap)}` +
    `.${scope} .art-grid__tile{min-width:0;${tile("m")}}` +
    at("tablet") +
    at("desktop")
  );
}

function join(...names: Array<string | undefined>): string {
  return names.filter(Boolean).join(" ");
}
