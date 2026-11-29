import { ThemeProvider } from "@sanity/ui";
import { buildTheme } from "@sanity/ui/theme";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_COLUMNS, type ArtGridValue, type LayoutOp } from "../src";
import { ArtGridEditor, type EditorTile } from "../src/studio/ArtGridEditor";

const theme = buildTheme();

afterEach(cleanup);

const editorTiles: EditorTile[] = [
  { key: "hero", type: "mediaTile", typeTitle: "Media", label: "Hero photo", canOverlap: false },
  { key: "note", type: "quoteTile", typeTitle: "Quote", label: "Pull quote", canOverlap: false },
];

const value: ArtGridValue = {
  _type: "artGrid",
  tiles: [
    { _key: "hero", _type: "mediaTile" },
    { _key: "note", _type: "quoteTile" },
  ],
  layout: [
    { _key: "hero", desktop: { col: 1, row: 1, colSpan: 6, rowSpan: 2 } },
    { _key: "orphan", desktop: { col: 1, row: 1, colSpan: 2, rowSpan: 1 } },
  ],
};

function renderEditor(
  props: Partial<Parameters<typeof ArtGridEditor>[0]> = {},
  onOp = vi.fn<(op: LayoutOp) => void>(),
) {
  render(
    <ThemeProvider theme={theme}>
      <ArtGridEditor
        tiles={editorTiles}
        value={value}
        columns={DEFAULT_COLUMNS}
        onOp={onOp}
        {...props}
      />
    </ThemeProvider>,
  );
  return onOp;
}

describe("<ArtGridEditor />", () => {
  it("moves, resizes, layers and resets a tile from the keyboard", () => {
    const onOp = renderEditor();
    const hero = screen.getByRole("button", { name: /Hero photo/ });

    fireEvent.keyDown(hero, { key: "ArrowRight" });
    expect(onOp).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "place",
        key: "hero",
        breakpoint: "desktop",
        placement: expect.objectContaining({ col: 2, row: 1, colSpan: 6, rowSpan: 2 }),
      }),
    );

    fireEvent.keyDown(hero, { key: "ArrowRight", shiftKey: true });
    expect(onOp).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "place",
        placement: expect.objectContaining({ col: 1, colSpan: 7 }),
      }),
    );

    fireEvent.keyDown(hero, { key: "]" });
    expect(onOp).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "place",
        placement: expect.objectContaining({ layer: 1 }),
      }),
    );

    fireEvent.keyDown(hero, { key: "Backspace" });
    expect(onOp).toHaveBeenLastCalledWith({ type: "reset", key: "hero", breakpoint: "desktop" });
  });

  it("offers mobile reorder controls and orphan cleanup", () => {
    const onOp = renderEditor();

    fireEvent.click(screen.getByRole("button", { name: "Clean up" }));
    expect(onOp).toHaveBeenLastCalledWith({ type: "removeOrphans", keys: ["orphan"] });

    fireEvent.click(screen.getByRole("tab", { name: /Mobile/ }));
    const moveDown = screen.getAllByRole("button", { name: "Move down" })[0]!;
    fireEvent.click(moveDown);
    expect(onOp).toHaveBeenLastCalledWith({ type: "reorder", keys: ["note", "hero"] });
  });

  it("warns when non-overlapping tiles overlap", () => {
    renderEditor({
      value: {
        ...value,
        layout: [
          { _key: "hero", desktop: { col: 1, row: 1, colSpan: 6, rowSpan: 2 } },
          { _key: "note", desktop: { col: 4, row: 1, colSpan: 4, rowSpan: 2 } },
        ],
      },
    });
    expect(screen.getByText(/2 tiles overlap on desktop/)).toBeTruthy();
  });
});
