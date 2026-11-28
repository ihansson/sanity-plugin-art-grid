import { describe, expect, it } from "vitest";
import { normalisePlacement } from "../src/core/layout";
import {
  applyLayoutOp,
  moveInOrder,
  movePlacement,
  resizePlacement,
  storedPlacement,
} from "../src/core/ops";
import type { ArtGridTileLayout } from "../src/core/types";

const base = normalisePlacement({ col: 3, row: 2, colSpan: 4, rowSpan: 2 }, 12);

describe("applyLayoutOp", () => {
  it("creates a layout entry when placing a tile for the first time", () => {
    const next = applyLayoutOp(undefined, {
      type: "place",
      key: "a",
      breakpoint: "desktop",
      placement: base,
    });
    expect(next).toEqual([
      {
        _key: "a",
        _type: "artGridTileLayout",
        desktop: { _type: "artGridPlacement", col: 3, row: 2, colSpan: 4, rowSpan: 2 },
      },
    ]);
  });

  it("updates only the targeted breakpoint and leaves the input untouched", () => {
    const layout: ArtGridTileLayout[] = [
      { _key: "a", mobile: { col: 1, row: 1, colSpan: 4, rowSpan: 1 } },
    ];
    const next = applyLayoutOp(layout, {
      type: "place",
      key: "a",
      breakpoint: "desktop",
      placement: base,
    });
    expect(next[0]!.mobile).toBe(layout[0]!.mobile);
    expect(next[0]!.desktop).toBeDefined();
    expect(layout[0]!.desktop).toBeUndefined();
  });

  it("resets a tile or a whole breakpoint back to auto", () => {
    const layout: ArtGridTileLayout[] = [
      { _key: "a", desktop: base, tablet: base },
      { _key: "b", tablet: base },
    ];
    expect(applyLayoutOp(layout, { type: "reset", key: "a", breakpoint: "tablet" })[0]).toEqual({
      _key: "a",
      desktop: base,
    });
    expect(applyLayoutOp(layout, { type: "resetBreakpoint", breakpoint: "tablet" })).toEqual([
      { _key: "a", desktop: base },
      { _key: "b" },
    ]);
  });

  it("writes and clears manual order", () => {
    const ordered = applyLayoutOp([{ _key: "a" }], { type: "reorder", keys: ["b", "a"] });
    expect(ordered).toEqual([
      { _key: "a", order: 1 },
      { _key: "b", _type: "artGridTileLayout", order: 0 },
    ]);
    expect(applyLayoutOp(ordered, { type: "clearOrder" })).toEqual([
      { _key: "a" },
      { _key: "b", _type: "artGridTileLayout" },
    ]);
  });

  it("removes orphaned entries", () => {
    expect(
      applyLayoutOp([{ _key: "a" }, { _key: "x" }], { type: "removeOrphans", keys: ["x"] }),
    ).toEqual([{ _key: "a" }]);
  });
});

describe("storedPlacement", () => {
  it("omits default tokens", () => {
    expect(storedPlacement({ ...base, layer: 0 })).toEqual({
      _type: "artGridPlacement",
      col: 3,
      row: 2,
      colSpan: 4,
      rowSpan: 2,
    });
    expect(storedPlacement({ ...base, layer: 2, align: "end" })).toMatchObject({
      layer: 2,
      align: "end",
    });
  });
});

describe("move and resize", () => {
  it("keeps moved tiles inside the grid", () => {
    expect(movePlacement(base, 11, 0, 12)).toMatchObject({ col: 9, row: 1, colSpan: 4 });
  });

  it("resizes from the bottom-right corner with a 1×1 minimum", () => {
    expect(resizePlacement(base, 12, 5, 12)).toMatchObject({ colSpan: 10, rowSpan: 4 });
    expect(resizePlacement(base, 1, 1, 12)).toMatchObject({ colSpan: 1, rowSpan: 1 });
    expect(resizePlacement(base, 40, 2, 12).colSpan).toBe(10);
  });

  it("moves keys within an order", () => {
    expect(moveInOrder(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveInOrder(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
  });
});
