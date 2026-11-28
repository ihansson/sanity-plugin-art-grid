import { ThLargeIcon } from "@sanity/icons/ThLarge";
import {
  defineArrayMember,
  defineField,
  defineType,
  type ArrayOfType,
  type ObjectInputProps,
} from "sanity";
import { findOverlapConflicts, resolveColumns, resolveLayout } from "../core/layout";
import {
  ALIGN_TOKENS,
  BREAKPOINTS,
  type ArtGridValue,
  type ColumnCounts,
  type GridPlacement,
} from "../core/types";
import { ArtGridInput, type ArtGridInputConfig } from "./ArtGridInput";

export interface ArtGridTypeOptions {
  /** Schema type name. Defaults to `artGrid`. */
  name?: string;
  title?: string;
  /** The blocks editors can place on the grid: inline objects or references. */
  tiles: ArrayOfType[];
  /** Tile `_type`s allowed to overlap other tiles, such as captions or stickers. */
  overlap?: string[];
  /** Columns per breakpoint. Defaults to 12 / 8 / 4; pass the same to `<ArtGrid />`. */
  columns?: Partial<ColumnCounts>;
  /** Height of one row in the Studio canvas, in pixels. */
  rowHeight?: number;
  /** Custom label for a tile on the canvas. Falls back to title, heading, caption, etc. */
  tileLabel?: (tile: Record<string, unknown>) => string | undefined;
}

const PLACEMENT_TYPE = "artGridPlacement";
const TILE_LAYOUT_TYPE = "artGridTileLayout";

export const artGridPlacementType = defineType({
  name: PLACEMENT_TYPE,
  title: "Grid placement",
  type: "object",
  fields: [
    defineField({ name: "col", type: "number", validation: (r) => r.required().integer().min(1) }),
    defineField({ name: "row", type: "number", validation: (r) => r.required().integer().min(1) }),
    defineField({
      name: "colSpan",
      type: "number",
      validation: (r) => r.required().integer().min(1),
    }),
    defineField({
      name: "rowSpan",
      type: "number",
      validation: (r) => r.required().integer().min(1),
    }),
    defineField({ name: "layer", type: "number", validation: (r) => r.integer().min(0) }),
    defineField({ name: "align", type: "string", options: { list: [...ALIGN_TOKENS] } }),
    defineField({ name: "justify", type: "string", options: { list: [...ALIGN_TOKENS] } }),
  ],
  preview: {
    select: { col: "col", row: "row", colSpan: "colSpan", rowSpan: "rowSpan" },
    prepare: ({ col, row, colSpan, rowSpan }: Partial<GridPlacement>) => ({
      title: `Col ${col} · span ${colSpan}, row ${row} · span ${rowSpan}`,
    }),
  },
});

export const artGridTileLayoutType = defineType({
  name: TILE_LAYOUT_TYPE,
  title: "Tile layout",
  type: "object",
  fields: [
    ...BREAKPOINTS.map((bp) => defineField({ name: bp, type: PLACEMENT_TYPE })),
    defineField({ name: "order", title: "Mobile order", type: "number" }),
  ],
});

/** Defines an art grid object type. Register it alongside the plugin's helper types. */
export function defineArtGridType(options: ArtGridTypeOptions) {
  const config: ArtGridInputConfig = {
    columns: resolveColumns(options.columns),
    overlap: options.overlap ?? [],
    rowHeight: options.rowHeight,
    tileLabel: options.tileLabel,
  };
  const canOverlap = (types: Map<string, string>) => (a: string, b: string) =>
    config.overlap.includes(types.get(a) ?? "") || config.overlap.includes(types.get(b) ?? "");

  function Input(props: ObjectInputProps) {
    return <ArtGridInput {...(props as ObjectInputProps<ArtGridValue>)} config={config} />;
  }

  return defineType({
    name: options.name ?? "artGrid",
    title: options.title ?? "Art grid",
    type: "object",
    icon: ThLargeIcon,
    components: { input: Input },
    fields: [
      defineField({
        name: "tiles",
        title: "Tiles",
        type: "array",
        of: options.tiles.map((member) => defineArrayMember(member)),
      }),
      defineField({
        name: "layout",
        type: "array",
        hidden: true,
        of: [defineArrayMember({ type: TILE_LAYOUT_TYPE })],
      }),
    ],
    validation: (rule) =>
      rule
        .custom((value: ArtGridValue | undefined) => {
          if (!value?.tiles?.length) return true;
          const types = new Map(value.tiles.map((t) => [t._key, t._type]));
          const conflicts = findOverlapConflicts(
            resolveLayout(value, config.columns),
            canOverlap(types),
          );
          if (!conflicts.length) return true;
          const where = [...new Set(conflicts.map((c) => c.breakpoint))].join(", ");
          return `Some tiles overlap on ${where}. Move them apart or allow their type in the plugin's overlap option.`;
        })
        .warning(),
    preview: {
      select: { tiles: "tiles" },
      prepare: ({ tiles }: { tiles?: unknown[] }) => ({
        title: options.title ?? "Art grid",
        subtitle: `${tiles?.length ?? 0} tiles`,
      }),
    },
  });
}
