import { insert, setIfMissing, set, unset, type FormPatch } from "sanity";
import { storedPlacement, type LayoutOp } from "../core/ops";
import type { ArtGridTileLayout, ArtGridValue } from "../core/types";

/**
 * Turns an editor op into real-time safe patches. Every patch targets a layout entry by
 * `_key`, never by index, so concurrent edits to other tiles are preserved.
 */
export function opToPatches(
  value: ArtGridValue | null | undefined,
  op: LayoutOp,
  typeName: string,
): FormPatch[] {
  const existing = new Set((value?.layout ?? []).map((l) => l._key));
  const at = (key: string, ...rest: string[]) => ["layout", { _key: key }, ...rest];
  const prelude = [setIfMissing({ _type: typeName }), setIfMissing([], ["layout"])];
  const append = (entries: ArtGridTileLayout[]) =>
    entries.length ? [insert(entries, "after", ["layout", -1])] : [];

  switch (op.type) {
    case "place": {
      const placement = storedPlacement(op.placement);
      if (existing.has(op.key)) return [set(placement, at(op.key, op.breakpoint))];
      return [
        ...prelude,
        ...append([{ _key: op.key, _type: "artGridTileLayout", [op.breakpoint]: placement }]),
      ];
    }
    case "reset":
      return existing.has(op.key) ? [unset(at(op.key, op.breakpoint))] : [];
    case "resetBreakpoint":
      return (value?.layout ?? [])
        .filter((l) => l[op.breakpoint])
        .map((l) => unset(at(l._key, op.breakpoint)));
    case "reorder": {
      const updates = op.keys
        .map((key, order) => ({ key, order }))
        .filter(({ key }) => existing.has(key))
        .map(({ key, order }) => set(order, at(key, "order")));
      const created = op.keys
        .map((key, order) => ({ key, order }))
        .filter(({ key }) => !existing.has(key))
        .map(({ key, order }) => ({ _key: key, _type: "artGridTileLayout" as const, order }));
      return created.length ? [...prelude, ...updates, ...append(created)] : updates;
    }
    case "clearOrder":
      return (value?.layout ?? [])
        .filter((l) => typeof l.order === "number")
        .map((l) => unset(at(l._key, "order")));
    case "removeOrphans":
      return op.keys.filter((key) => existing.has(key)).map((key) => unset(at(key)));
  }
}
