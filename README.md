# @ihansson/sanity-plugin-art-grid

[![npm](https://img.shields.io/npm/v/@ihansson/sanity-plugin-art-grid)](https://www.npmjs.com/package/@ihansson/sanity-plugin-art-grid)
[![CI](https://github.com/ihansson/sanity-plugin-art-grid/actions/workflows/ci.yml/badge.svg)](https://github.com/ihansson/sanity-plugin-art-grid/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@ihansson/sanity-plugin-art-grid)](./LICENSE)

A Sanity Studio field for art-directed bento and collage grids. Editors drag and resize tiles on a 12-column canvas, preview desktop, tablet and mobile side by side, and store coordinates instead of CSS.

## Why

Campaign pages rarely want a uniform stack of cards. Designers want a wide image beside a short quote, a sticker overlapping a photo, and empty tracks left on purpose. Giving editors raw grid classes breaks mobile. This plugin keeps the control inside a fixed set of columns, spans and alignment tokens.

## Install

```sh
npm install @ihansson/sanity-plugin-art-grid
```

Sanity Studio v6 (6.27 or later) or v7 is required (`sanity` and `styled-components` are peers), with Node.js 22.12 or later. The `./react` entry only needs React 19.2.2 or later, so a Next.js app can render the grid without installing Studio.

## Studio

```ts
// sanity.config.ts
import { defineConfig } from "sanity";
import { artGrid } from "@ihansson/sanity-plugin-art-grid";

export default defineConfig({
  // ...
  plugins: [
    artGrid({
      tiles: [{ type: "mediaTile" }, { type: "quoteTile" }, { type: "stickerTile" }],
      overlap: ["stickerTile"],
    }),
  ],
});
```

`tiles` are the object or reference types editors can place. `overlap` lists the `_type`s allowed to sit on top of other tiles. Anything else that overlaps gets a warning in the editor and on the document.

Then add a field:

```ts
defineField({ name: "grid", type: "artGrid" });
```

| Option      | Default      | Description                                                                                        |
| ----------- | ------------ | -------------------------------------------------------------------------------------------------- |
| `name`      | `"artGrid"`  | Schema type name.                                                                                  |
| `title`     | `"Art grid"` | Field title.                                                                                       |
| `tiles`     |              | Members of the tile array.                                                                         |
| `overlap`   | `[]`         | Tile types that may overlap.                                                                       |
| `columns`   | `12 / 8 / 4` | Columns for desktop, tablet and mobile. Pass the same values to `<ArtGrid />`.                     |
| `rowHeight` | `40`         | Row height in the Studio canvas, in pixels.                                                        |
| `tileLabel` |              | Label for a tile on the canvas. Falls back to title, heading, caption, quote, then image alt text. |

The canvas shows one breakpoint at a time. Drag a tile to move it, drag its corner to resize, and use the arrow keys (hold Shift to resize). The inspector sets layer and alignment. Tiles without a placement are packed automatically: desktop fills free cells, tablet scales the desktop layout down, and mobile stacks in reading order. The mobile tab can override that stack order.

## Rendering

```tsx
import { ArtGrid } from "@ihansson/sanity-plugin-art-grid/react";

export function Page({ grid }) {
  return (
    <ArtGrid
      value={grid}
      renderTile={(tile) => {
        if (tile._type === "quoteTile") return <blockquote>{tile.quote}</blockquote>;
        return null;
      }}
    />
  );
}
```

`<ArtGrid />` renders with CSS Grid and switches layouts using container queries, so it follows the width it is given rather than the viewport. It has no hooks, so it can render in a React Server Component. Tiles are keyed by `_key`.

| Prop          | Default      | Description                                                      |
| ------------- | ------------ | ---------------------------------------------------------------- |
| `value`       |              | The field value.                                                 |
| `renderTile`  |              | Renders one tile. The grid wrapper is handled for you.           |
| `columns`     | `12 / 8 / 4` | Must match the plugin option.                                    |
| `breakpoints` | `640 / 1024` | Container widths, in pixels, where tablet and desktop take over. |
| `rowHeight`   | `"5rem"`     | Minimum row track height, as a CSS length.                       |
| `gap`         | `"1rem"`     | Gap between tracks.                                              |

## Stored value

Only coordinates, spans, alignment tokens and block references are stored. There are no inline styles.

```json
{
  "_type": "artGrid",
  "tiles": [{ "_key": "hero", "_type": "mediaTile", "caption": "Spring" }],
  "layout": [
    {
      "_key": "hero",
      "desktop": { "_type": "artGridPlacement", "col": 1, "row": 1, "colSpan": 7, "rowSpan": 4 }
    }
  ]
}
```

A missing breakpoint means "place this automatically". `layer` defaults to 0, and `align` and `justify` default to `stretch`, so those are left out when they are the default. `order` is the manual mobile stack position.

## Development

```sh
pnpm install
pnpm test
pnpm build
```

## License

[MIT](./LICENSE) © Ian Hansson
