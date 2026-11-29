import { describe, expect, it } from "vitest";
import { opToPatches as toPatches } from "../src/studio/patches";
import { guessTileLabel, tileThumbnail } from "../src/studio/labels";
import type { ArtGridValue } from "../src/core/types";

// Patches carry an internal symbol; compare their JSON form.
const opToPatches = (...args: Parameters<typeof toPatches>) =>
  JSON.parse(JSON.stringify(toPatches(...args))) as unknown[];

const placement = { col: 2, row: 1, colSpan: 4, rowSpan: 2, layer: 0 };
const value: ArtGridValue = {
  _type: "artGrid",
  tiles: [
    { _key: "a", _type: "card" },
    { _key: "b", _type: "card" },
  ],
  layout: [{ _key: "a", desktop: placement, order: 1 }],
};

describe("opToPatches", () => {
  it("sets a breakpoint on an existing entry by key", () => {
    expect(
      opToPatches(value, { type: "place", key: "a", breakpoint: "tablet", placement }, "artGrid"),
    ).toEqual([
      {
        type: "set",
        path: ["layout", { _key: "a" }, "tablet"],
        value: { _type: "artGridPlacement", col: 2, row: 1, colSpan: 4, rowSpan: 2 },
      },
    ]);
  });

  it("appends a new entry when a tile is placed for the first time", () => {
    const patches = opToPatches(
      value,
      { type: "place", key: "b", breakpoint: "desktop", placement },
      "artGrid",
    );
    expect(patches).toEqual([
      { type: "setIfMissing", path: [], value: { _type: "artGrid" } },
      { type: "setIfMissing", path: ["layout"], value: [] },
      {
        type: "insert",
        path: ["layout", -1],
        position: "after",
        items: [
          {
            _key: "b",
            _type: "artGridTileLayout",
            desktop: { _type: "artGridPlacement", col: 2, row: 1, colSpan: 4, rowSpan: 2 },
          },
        ],
      },
    ]);
  });

  it("unsets placements to go back to auto", () => {
    expect(
      opToPatches(value, { type: "reset", key: "a", breakpoint: "desktop" }, "artGrid"),
    ).toEqual([{ type: "unset", path: ["layout", { _key: "a" }, "desktop"] }]);
    expect(
      opToPatches(value, { type: "reset", key: "b", breakpoint: "desktop" }, "artGrid"),
    ).toEqual([]);
    expect(
      opToPatches(value, { type: "resetBreakpoint", breakpoint: "desktop" }, "artGrid"),
    ).toEqual([{ type: "unset", path: ["layout", { _key: "a" }, "desktop"] }]);
  });

  it("writes mobile order for existing and new entries", () => {
    const patches = opToPatches(value, { type: "reorder", keys: ["b", "a"] }, "artGrid");
    expect(patches).toContainEqual({
      type: "set",
      path: ["layout", { _key: "a" }, "order"],
      value: 1,
    });
    expect(patches.at(-1)).toMatchObject({
      type: "insert",
      items: [{ _key: "b", _type: "artGridTileLayout", order: 0 }],
    });
    expect(opToPatches(value, { type: "clearOrder" }, "artGrid")).toEqual([
      { type: "unset", path: ["layout", { _key: "a" }, "order"] },
    ]);
  });

  it("removes orphaned entries by key", () => {
    expect(opToPatches(value, { type: "removeOrphans", keys: ["a", "zzz"] }, "artGrid")).toEqual([
      { type: "unset", path: ["layout", { _key: "a" }] },
    ]);
  });
});

describe("tile labels and thumbnails", () => {
  it("prefers common text fields, then Portable Text and image alt text", () => {
    expect(guessTileLabel({ heading: "  Hello " })).toBe("Hello");
    expect(
      guessTileLabel({
        body: [
          {
            _type: "block",
            children: [{ _type: "span", text: "Rich " }, { text: "editorial copy" }],
          },
        ],
      }),
    ).toBe("Rich editorial copy");
    expect(guessTileLabel({ image: { alt: "A cat" } })).toBe("A cat");
    expect(guessTileLabel({ count: 3 })).toBeUndefined();
  });

  it("builds a CDN URL from an image asset reference", () => {
    expect(
      tileThumbnail(
        { image: { asset: { _ref: "image-abc123-1200x800-jpg" } } },
        "proj",
        "production",
      ),
    ).toBe(
      "https://cdn.sanity.io/images/proj/production/abc123-1200x800.jpg?w=480&fit=max&auto=format",
    );
    expect(
      tileThumbnail(
        { gallery: [{ asset: { _ref: "image-xyz789-800x600-webp" } }] },
        "proj",
        "production",
      ),
    ).toBe(
      "https://cdn.sanity.io/images/proj/production/xyz789-800x600.webp?w=480&fit=max&auto=format",
    );
    expect(
      tileThumbnail({ image: { asset: { _ref: "image-abc123-1200x800-jpg" } } }, "", "prod"),
    ).toBeUndefined();
    expect(tileThumbnail({ file: { asset: { _ref: "file-x-pdf" } } }, "p", "d")).toBeUndefined();
  });
});
