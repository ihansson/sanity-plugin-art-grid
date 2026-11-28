import { definePlugin } from "sanity";
import {
  artGridPlacementType,
  artGridTileLayoutType,
  defineArtGridType,
  type ArtGridTypeOptions,
} from "./studio/schema";

export type ArtGridPluginOptions = ArtGridTypeOptions;

/**
 * Adds an `artGrid` object type (or your own `name`) with a drag-and-span layout input.
 *
 * ```ts
 * plugins: [artGrid({ tiles: [{ type: "mediaTile" }, { type: "quoteTile" }], overlap: ["quoteTile"] })]
 * ```
 */
export const artGrid = definePlugin<ArtGridPluginOptions>((options) => ({
  name: "@ihansson/sanity-plugin-art-grid",
  schema: {
    types: [artGridPlacementType, artGridTileLayoutType, defineArtGridType(options)],
  },
}));

export {
  artGridPlacementType,
  artGridTileLayoutType,
  defineArtGridType,
  type ArtGridTypeOptions,
} from "./studio/schema";
export { ArtGridEditor, type ArtGridEditorProps, type EditorTile } from "./studio/ArtGridEditor";
export {
  ArtGridInput,
  type ArtGridInputConfig,
  type ArtGridInputProps,
} from "./studio/ArtGridInput";
export { opToPatches } from "./studio/patches";
export {
  applyLayoutOp,
  moveInOrder,
  movePlacement,
  resizePlacement,
  storedPlacement,
  type LayoutOp,
} from "./core/ops";
export * from "./react";
