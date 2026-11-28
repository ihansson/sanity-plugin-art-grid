import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArtGrid, artGridCss, type ArtGridValue } from "../src/react";

interface Card {
  _key: string;
  _type: "card";
  title: string;
}

const value: ArtGridValue<Card> = {
  _type: "artGrid",
  tiles: [
    { _key: "a", _type: "card", title: "Hero" },
    { _key: "b", _type: "card", title: "Side" },
  ],
  layout: [
    {
      _key: "a",
      desktop: { col: 1, row: 1, colSpan: 8, rowSpan: 3, layer: 1, align: "end" },
    },
    { _key: "orphan", desktop: { col: 1, row: 1, colSpan: 1, rowSpan: 1 } },
  ],
};

describe("<ArtGrid />", () => {
  it("renders on the server with placement variables for every breakpoint", () => {
    const html = renderToStaticMarkup(
      <ArtGrid value={value} className="mine" renderTile={(tile) => <h2>{tile.title}</h2>} />,
    );
    expect(html).toContain('class="art-grid-12-8-4-640-1024 mine"');
    expect(html).toContain("<h2>Hero</h2><");
    expect(html).toContain("--ag-d-area:1 / 1 / span 3 / span 8");
    expect(html).toContain("--ag-d-z:1");
    expect(html).toContain("--ag-d-align:end");
    expect(html).toContain("--ag-m-area:1 / 1 / span 3 / span 4");
    expect(html).toContain('data-tile-type="card"');
    expect(html.match(/art-grid__tile/g)).toHaveLength(2 + 3);
  });

  it("passes resolved placements to renderTile", () => {
    const seen: string[] = [];
    renderToStaticMarkup(
      <ArtGrid
        value={value}
        renderTile={(tile, info) => {
          seen.push(`${tile._key}:${info.index}:${info.placements.desktop.col}`);
          return null;
        }}
      />,
    );
    expect(seen).toEqual(["a:0:1", "b:1:9"]);
  });

  it("renders nothing inside the grid for empty values", () => {
    const html = renderToStaticMarkup(<ArtGrid value={null} renderTile={() => null} />);
    expect(html).toContain('<div class="art-grid__grid"></div>');
  });
});

describe("artGridCss", () => {
  it("switches column counts with container queries", () => {
    const css = artGridCss(
      "s",
      { desktop: 12, tablet: 6, mobile: 2 },
      { tablet: 500, desktop: 900 },
    );
    expect(css).toContain(".s{container-type:inline-size}");
    expect(css).toContain("--ag-cols:2;");
    expect(css).toContain("@container (min-width:500px){.s .art-grid__grid{--ag-cols:6}");
    expect(css).toContain("@container (min-width:900px){.s .art-grid__grid{--ag-cols:12}");
  });
});
