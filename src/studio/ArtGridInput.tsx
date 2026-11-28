import { Stack } from "@sanity/ui";
import { useCallback, useMemo } from "react";
import { useDataset, useProjectId, type ArraySchemaType, type ObjectInputProps } from "sanity";
import type { LayoutOp } from "../core/ops";
import type { ArtGridValue, ColumnCounts } from "../core/types";
import { ArtGridEditor, type EditorTile } from "./ArtGridEditor";
import { guessTileLabel, tileThumbnail } from "./labels";
import { opToPatches } from "./patches";

export interface ArtGridInputConfig {
  columns: ColumnCounts;
  overlap: readonly string[];
  rowHeight?: number;
  tileLabel?: (tile: Record<string, unknown>) => string | undefined;
}

export type ArtGridInputProps = ObjectInputProps<ArtGridValue> & { config: ArtGridInputConfig };

/** The Studio input: the layout canvas on top, Sanity's own tile editing underneath. */
export function ArtGridInput(props: ArtGridInputProps) {
  const { value, onChange, readOnly, schemaType, config } = props;
  const projectId = useProjectId();
  const dataset = useDataset();

  const memberTitles = useMemo(() => {
    const tilesField = schemaType.fields.find((f) => f.name === "tiles");
    const members = (tilesField?.type as ArraySchemaType | undefined)?.of ?? [];
    return new Map(members.map((m) => [m.name, m.title ?? m.name]));
  }, [schemaType]);

  const tiles = useMemo<EditorTile[]>(
    () =>
      (value?.tiles ?? [])
        .filter((tile) => typeof tile?._key === "string")
        .map((tile) => {
          const fields = tile as unknown as Record<string, unknown>;
          const typeTitle = memberTitles.get(tile._type) ?? tile._type;
          return {
            key: tile._key,
            type: tile._type,
            typeTitle,
            label: config.tileLabel?.(fields) ?? guessTileLabel(fields) ?? typeTitle,
            thumbnail: tileThumbnail(fields, projectId, dataset),
            canOverlap: config.overlap.includes(tile._type),
          };
        }),
    [value?.tiles, memberTitles, config, projectId, dataset],
  );

  const onOp = useCallback(
    (op: LayoutOp) => {
      const patches = opToPatches(value, op, schemaType.name);
      if (patches.length) onChange(patches);
    },
    [value, onChange, schemaType.name],
  );

  return (
    <Stack gap={5}>
      <ArtGridEditor
        tiles={tiles}
        value={value}
        columns={config.columns}
        onOp={onOp}
        readOnly={!!readOnly}
        rowHeight={config.rowHeight}
      />
      {props.renderDefault(props)}
    </Stack>
  );
}
