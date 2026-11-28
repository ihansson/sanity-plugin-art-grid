import { describe, expect, it } from "vitest";
import {
  findOverlapConflicts,
  normalisePlacement,
  orphanedLayoutKeys,
  rectsOverlap,
  resolveLayout,
  rowCount,
} from "../src/core/layout";
import type { ArtGridValue, ResolvedTile } from "../src/core/types";

const tiles = (...keys: string[]) => keys.map((_key) => ({ _key, _type: "card" }));
const at = (tiles: ResolvedTile[], key: string) => tiles.find((t) => t.key === key)!.placement;
const rect = (col: number, row: number, colSpan: number, rowSpan: number) => ({
  col,
  row,
  colSpan,
  rowSpan,
});

describe("normalisePlacement", () => {
  it("clamps spans and positions into the grid and fills default tokens", () => {
    expect(normalisePlacement({ col: 11, row: 0, colSpan: 6, rowSpan: 2.4 }, 12)).toEqual({
      col: 7,
      row: 1,
      colSpan: 6,
      rowSpan: 2,
      layer: 0,
      align: "stretch",
      justify: "stretch",
    });
    expect(normalisePlacement({ col: 1, row: 1, colSpan: 40, rowSpan: 1 }, 4).colSpan).toBe(4);
  });

  it("drops unknown alignment tokens", () => {
    const p = normalisePlacement(
      { col: 1, row: 1, colSpan: 1, rowSpan: 1, align: "middle" as never, justify: "end" },
      12,
    );
    expect(p.align).toBe("stretch");
    expect(p.justify).toBe("end");
  });

  it("reads tokens carrying Visual Editing stega characters", () => {
    const stega = "center\u200B\u200C\u200D\uFEFF\u200B";
    expect(
      normalisePlacement({ col: 1, row: 1, colSpan: 1, rowSpan: 1, align: stega as never }, 12),
    ).toMatchObject({ align: "center" });
  });
});

describe("rectsOverlap", () => {
  it("treats shared edges as not overlapping", () => {
    expect(rectsOverlap(rect(1, 1, 6, 2), rect(7, 1, 6, 2))).toBe(false);
    expect(rectsOverlap(rect(1, 1, 6, 2), rect(1, 3, 6, 2))).toBe(false);
    expect(rectsOverlap(rect(1, 1, 6, 2), rect(6, 2, 2, 2))).toBe(true);
  });
});

describe("resolveLayout", () => {
  it("auto-places unplaced desktop tiles three to a row", () => {
    const { desktop } = resolveLayout({ tiles: tiles("a", "b", "c", "d") });
    expect(desktop.map((t) => [t.placement.col, t.placement.row])).toEqual([
      [1, 1],
      [5, 1],
      [9, 1],
      [1, 3],
    ]);
    expect(desktop.every((t) => t.auto)).toBe(true);
  });

  it("keeps explicit placements and packs auto tiles around them", () => {
    const value: ArtGridValue = {
      tiles: tiles("hero", "b"),
      layout: [{ _key: "hero", desktop: { col: 1, row: 1, colSpan: 8, rowSpan: 4 } }],
    };
    const { desktop } = resolveLayout(value);
    expect(desktop[0]).toMatchObject({ key: "hero", auto: false });
    expect(at(desktop, "b")).toMatchObject({ col: 9, row: 1, colSpan: 4 });
  });

  it("leaves empty tracks alone", () => {
    const value: ArtGridValue = {
      tiles: tiles("a"),
      layout: [{ _key: "a", desktop: { col: 4, row: 3, colSpan: 2, rowSpan: 1 } }],
    };
    expect(at(resolveLayout(value).desktop, "a")).toMatchObject({ col: 4, row: 3 });
    expect(rowCount(resolveLayout(value).desktop)).toBe(3);
  });

  it("scales the desktop layout onto the tablet grid", () => {
    const value: ArtGridValue = {
      tiles: tiles("a", "b"),
      layout: [
        { _key: "a", desktop: { col: 1, row: 1, colSpan: 6, rowSpan: 2 } },
        { _key: "b", desktop: { col: 7, row: 1, colSpan: 6, rowSpan: 2 } },
      ],
    };
    const { tablet } = resolveLayout(value);
    expect(at(tablet, "a")).toMatchObject({ col: 1, colSpan: 4, row: 1 });
    expect(at(tablet, "b")).toMatchObject({ col: 5, colSpan: 4, row: 1 });
  });

  it("pushes scaled tablet tiles down instead of colliding", () => {
    const value: ArtGridValue = {
      tiles: tiles("a", "b"),
      layout: [
        { _key: "a", desktop: { col: 1, row: 1, colSpan: 7, rowSpan: 2 } },
        { _key: "b", desktop: { col: 8, row: 1, colSpan: 5, rowSpan: 2 } },
      ],
    };
    const { tablet } = resolveLayout(value);
    const a = at(tablet, "a");
    const b = at(tablet, "b");
    expect(rectsOverlap(a, b)).toBe(false);
  });

  it("keeps deliberate desktop overlaps on tablet", () => {
    const value: ArtGridValue = {
      tiles: tiles("image", "caption"),
      layout: [
        { _key: "image", desktop: { col: 1, row: 1, colSpan: 8, rowSpan: 4 } },
        { _key: "caption", desktop: { col: 6, row: 3, colSpan: 4, rowSpan: 2, layer: 2 } },
      ],
    };
    const { tablet } = resolveLayout(value);
    expect(rectsOverlap(at(tablet, "image"), at(tablet, "caption"))).toBe(true);
    expect(at(tablet, "caption").layer).toBe(2);
  });

  it("stacks tiles full width on mobile in reading order", () => {
    const value: ArtGridValue = {
      // Array order differs from visual order.
      tiles: tiles("second", "first"),
      layout: [
        { _key: "second", desktop: { col: 1, row: 5, colSpan: 12, rowSpan: 2 } },
        { _key: "first", desktop: { col: 1, row: 1, colSpan: 12, rowSpan: 4 } },
      ],
    };
    const { mobile } = resolveLayout(value);
    expect(at(mobile, "first")).toEqual(expect.objectContaining({ col: 1, row: 1, colSpan: 4 }));
    expect(at(mobile, "first").rowSpan).toBe(3);
    expect(at(mobile, "second").row).toBe(4);
  });

  it("pairs small tiles side by side on mobile", () => {
    const value: ArtGridValue = {
      tiles: tiles("s1", "s2", "wide"),
      layout: [
        { _key: "s1", desktop: { col: 1, row: 1, colSpan: 3, rowSpan: 1 } },
        { _key: "s2", desktop: { col: 4, row: 1, colSpan: 3, rowSpan: 1 } },
        { _key: "wide", desktop: { col: 7, row: 1, colSpan: 6, rowSpan: 2 } },
      ],
    };
    const { mobile } = resolveLayout(value);
    expect(at(mobile, "s1")).toMatchObject({ col: 1, row: 1, colSpan: 2 });
    expect(at(mobile, "s2")).toMatchObject({ col: 3, row: 1, colSpan: 2 });
    expect(at(mobile, "wide")).toMatchObject({ col: 1, row: 2, colSpan: 4 });
  });

  it("honours manual mobile order overrides", () => {
    const value: ArtGridValue = {
      tiles: tiles("a", "b", "c"),
      layout: [
        { _key: "a", order: 2 },
        { _key: "b", order: 0 },
        { _key: "c", order: 1 },
      ],
    };
    const { mobile } = resolveLayout(value);
    const sorted = [...mobile].sort((x, y) => x.placement.row - y.placement.row);
    expect(sorted.map((t) => t.key)).toEqual(["b", "c", "a"]);
  });

  it("supports custom column counts", () => {
    const { desktop, mobile } = resolveLayout(
      { tiles: tiles("a", "b") },
      { desktop: 6, mobile: 2 },
    );
    expect(at(desktop, "b")).toMatchObject({ col: 3, colSpan: 2 });
    expect(at(mobile, "a").colSpan).toBe(2);
  });

  it("ignores malformed data", () => {
    const value = {
      tiles: [{ _key: "a", _type: "card" }, { _type: "card" }, null],
      layout: [{ _key: "a", desktop: { col: "1" } }, null],
    } as unknown as ArtGridValue;
    const { desktop } = resolveLayout(value);
    expect(desktop).toHaveLength(1);
    expect(desktop[0]!.auto).toBe(true);
    expect(resolveLayout(undefined).desktop).toEqual([]);
  });
});

describe("findOverlapConflicts", () => {
  const value: ArtGridValue = {
    tiles: [
      { _key: "img", _type: "image" },
      { _key: "cap", _type: "caption" },
    ],
    layout: [
      { _key: "img", desktop: { col: 1, row: 1, colSpan: 8, rowSpan: 4 } },
      { _key: "cap", desktop: { col: 6, row: 3, colSpan: 4, rowSpan: 2 } },
    ],
  };

  it("reports overlapping pairs", () => {
    const conflicts = findOverlapConflicts(resolveLayout(value));
    expect(conflicts.map((c) => c.breakpoint)).toEqual(["desktop", "tablet"]);
    expect(conflicts[0]!.keys).toEqual(["img", "cap"]);
  });

  it("lets the caller allow specific pairs", () => {
    expect(findOverlapConflicts(resolveLayout(value), (a, b) => [a, b].includes("cap"))).toEqual(
      [],
    );
  });
});

describe("orphanedLayoutKeys", () => {
  it("lists layout entries whose tile was removed", () => {
    expect(
      orphanedLayoutKeys({ tiles: tiles("a"), layout: [{ _key: "a" }, { _key: "gone" }] }),
    ).toEqual(["gone"]);
  });
});
