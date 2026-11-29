import { ArrowDownIcon } from "@sanity/icons/ArrowDown";
import { ArrowUpIcon } from "@sanity/icons/ArrowUp";
import { DesktopIcon } from "@sanity/icons/Desktop";
import { MobileDeviceIcon } from "@sanity/icons/MobileDevice";
import { ResetIcon } from "@sanity/icons/Reset";
import { TabletDeviceIcon } from "@sanity/icons/TabletDevice";
import { WarningOutlineIcon } from "@sanity/icons/WarningOutline";
import {
  Badge,
  Box,
  Button,
  Card,
  Flex,
  Select,
  Stack,
  Tab,
  TabList,
  Text,
  useTheme_v2,
} from "@sanity/ui";
import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  findOverlapConflicts,
  layoutMap,
  MAX_LAYER,
  mobileOrder,
  orphanedLayoutKeys,
  readingOrder,
  resolveLayout,
  rowCount,
} from "../core/layout";
import { moveInOrder, movePlacement, resizePlacement, type LayoutOp } from "../core/ops";
import {
  ALIGN_TOKENS,
  BREAKPOINTS,
  type AlignToken,
  type ArtGridValue,
  type BreakpointName,
  type ColumnCounts,
  type ResolvedPlacement,
  type ResolvedTile,
} from "../core/types";

/** What the editor needs to know about each tile to draw it. */
export interface EditorTile {
  key: string;
  type: string;
  /** Human-readable name of the tile's schema type. */
  typeTitle: string;
  label: string;
  thumbnail?: string;
  /** Whether this tile may sit on top of others without a warning. */
  canOverlap: boolean;
}

export interface ArtGridEditorProps {
  tiles: EditorTile[];
  value: ArtGridValue | null | undefined;
  columns: ColumnCounts;
  onOp: (op: LayoutOp) => void;
  readOnly?: boolean;
  /** Height of one row track in the editor canvas, in pixels. */
  rowHeight?: number;
}

const GAP = 6;
const EXTRA_ROWS = 2;
const MIN_ROWS = 4;

const BP_META: Record<BreakpointName, { title: string; icon: typeof DesktopIcon; width: string }> =
  {
    desktop: { title: "Desktop", icon: DesktopIcon, width: "100%" },
    tablet: { title: "Tablet", icon: TabletDeviceIcon, width: "72%" },
    mobile: { title: "Mobile", icon: MobileDeviceIcon, width: "360px" },
  };

const ALIGN_LABELS: Record<AlignToken, string> = {
  stretch: "Stretch",
  start: "Start",
  center: "Center",
  end: "End",
};

interface Drag {
  key: string;
  mode: "move" | "resize";
  pointerId: number;
  startCol: number;
  startRow: number;
  origin: ResolvedPlacement;
  preview: ResolvedPlacement;
}

/** A visual drag-and-span editor for an art grid. Fully controlled: edits come out as ops. */
export function ArtGridEditor({
  tiles,
  value,
  columns,
  onOp,
  readOnly,
  rowHeight = 40,
}: ArtGridEditorProps) {
  const theme = useTheme_v2();
  const [breakpoint, setBreakpoint] = useState<BreakpointName>("desktop");
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const tileByKey = useMemo(() => new Map(tiles.map((t) => [t.key, t])), [tiles]);
  const hues = useMemo(() => new Map(tiles.map((t, i) => [t.key, (i * 47 + 250) % 360])), [tiles]);
  const layout = useMemo(() => resolveLayout(value, columns), [value, columns]);
  const conflicts = useMemo(
    () =>
      findOverlapConflicts(
        layout,
        (a, b) => !!tileByKey.get(a)?.canOverlap || !!tileByKey.get(b)?.canOverlap,
      ),
    [layout, tileByKey],
  );
  const orphans = useMemo(() => orphanedLayoutKeys(value), [value]);

  const cols = columns[breakpoint];
  const current = layout[breakpoint].map((t) =>
    drag && t.key === drag.key ? { ...t, placement: drag.preview } : t,
  );
  const rows = Math.max(rowCount(current), MIN_ROWS - EXTRA_ROWS) + EXTRA_ROWS;
  const conflicted = new Set(
    conflicts.filter((c) => c.breakpoint === breakpoint).flatMap((c) => c.keys),
  );
  const selectedTile = current.find((t) => t.key === selected) ?? null;
  const explicitCount = layout[breakpoint].filter((t) => !t.auto).length;

  const cellAt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const colWidth = (rect.width - GAP * (cols - 1)) / cols;
    return {
      col: clamp(Math.floor((clientX - rect.left) / (colWidth + GAP)) + 1, 1, cols),
      row: Math.max(1, Math.floor((clientY - rect.top) / (rowHeight + GAP)) + 1),
    };
  };

  const place = (key: string, placement: ResolvedPlacement) =>
    onOp({ type: "place", key, breakpoint, placement });

  const startDrag = (event: PointerEvent, tile: ResolvedTile, mode: Drag["mode"]) => {
    setSelected(tile.key);
    if (readOnly || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const cell = cellAt(event.clientX, event.clientY);
    setDrag({
      key: tile.key,
      mode,
      pointerId: event.pointerId,
      startCol: cell.col,
      startRow: cell.row,
      origin: tile.placement,
      preview: tile.placement,
    });
  };

  const moveDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const cell = cellAt(event.clientX, event.clientY);
    const { origin } = drag;
    const preview =
      drag.mode === "move"
        ? movePlacement(
            origin,
            origin.col + cell.col - drag.startCol,
            origin.row + cell.row - drag.startRow,
            cols,
          )
        : resizePlacement(origin, cell.col, cell.row, cols);
    if (!samePlacement(preview, drag.preview)) setDrag({ ...drag, preview });
  };

  const endDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!samePlacement(drag.preview, drag.origin)) place(drag.key, drag.preview);
    setDrag(null);
  };

  const onTileKey = (event: KeyboardEvent, tile: ResolvedTile) => {
    if (event.key === "Escape") return setSelected(null);
    if (readOnly) return;
    const p = tile.placement;
    if ((event.key === "Backspace" || event.key === "Delete") && !tile.auto) {
      event.preventDefault();
      onOp({ type: "reset", key: tile.key, breakpoint });
      return;
    }
    if (event.key === "[" || event.key === "]") {
      event.preventDefault();
      const layer = clamp(p.layer + (event.key === "]" ? 1 : -1), 0, MAX_LAYER);
      if (layer !== p.layer) place(tile.key, { ...p, layer });
      return;
    }
    const delta = ARROWS[event.key];
    if (!delta) return;
    event.preventDefault();
    const next = event.shiftKey
      ? resizePlacement(p, p.col + p.colSpan - 1 + delta[0], p.row + p.rowSpan - 1 + delta[1], cols)
      : movePlacement(p, p.col + delta[0], p.row + delta[1], cols);
    if (!samePlacement(next, p)) place(tile.key, next);
  };

  const order = mobileOrder(
    readingOrder(
      tiles.map((t) => t.key),
      layout.desktop,
    ),
    layoutMap(value),
  );
  const hasManualOrder = (value?.layout ?? []).some((l) => typeof l.order === "number");

  return (
    <Stack gap={4}>
      <Flex align="center" gap={2} wrap="wrap">
        <TabList gap={1}>
          {BREAKPOINTS.map((bp) => (
            <Tab
              key={bp}
              id={`art-grid-tab-${bp}`}
              aria-controls="art-grid-canvas"
              icon={BP_META[bp].icon}
              label={`${BP_META[bp].title} · ${columns[bp]}`}
              selected={breakpoint === bp}
              onClick={() => setBreakpoint(bp)}
            />
          ))}
        </TabList>
        <Box flex={1} />
        <Text size={1} muted>
          {explicitCount === 0
            ? "All tiles auto-placed"
            : `${explicitCount} of ${tiles.length} placed by hand`}
        </Text>
        <Button
          mode="ghost"
          fontSize={1}
          padding={2}
          icon={ResetIcon}
          text="Reset to auto"
          disabled={readOnly || explicitCount === 0}
          onClick={() => onOp({ type: "resetBreakpoint", breakpoint })}
        />
      </Flex>

      {tiles.length === 0 ? (
        <Card padding={4} radius={2} border tone="transparent">
          <Text size={1} muted align="center">
            Add tiles below, then arrange them here.
          </Text>
        </Card>
      ) : (
        <Box style={{ width: BP_META[breakpoint].width, maxWidth: "100%", margin: "0 auto" }}>
          <div
            ref={canvasRef}
            id="art-grid-canvas"
            role="tabpanel"
            aria-labelledby={`art-grid-tab-${breakpoint}`}
            onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}
            style={{
              position: "relative",
              display: "grid",
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, ${rowHeight}px)`,
              gap: GAP,
              touchAction: "none",
              userSelect: "none",
            }}
          >
            {Array.from({ length: rows * cols }, (_, i) => (
              <div
                key={`cell-${i}`}
                aria-hidden
                style={{
                  gridArea: `${Math.floor(i / cols) + 1} / ${(i % cols) + 1}`,
                  border: `1px dashed ${theme.color.border}`,
                  borderRadius: 4,
                  pointerEvents: "none",
                }}
              />
            ))}
            {current.map((tile) => {
              const info = tileByKey.get(tile.key);
              if (!info) return null;
              return (
                <CanvasTile
                  key={tile.key}
                  tile={tile}
                  info={info}
                  hue={hues.get(tile.key) ?? 0}
                  selected={selected === tile.key}
                  dragging={drag?.key === tile.key}
                  conflict={conflicted.has(tile.key)}
                  readOnly={readOnly}
                  onPointerDown={(e) => startDrag(e, tile, "move")}
                  onResizeStart={(e) => startDrag(e, tile, "resize")}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onKeyDown={(e) => onTileKey(e, tile)}
                  onFocus={() => setSelected(tile.key)}
                />
              );
            })}
          </div>
        </Box>
      )}

      {conflicted.size > 0 && (
        <Card padding={3} radius={2} tone="caution" border>
          <Flex gap={3} align="center">
            <Text size={1}>
              <WarningOutlineIcon />
            </Text>
            <Text size={1}>
              {conflicted.size} tiles overlap on {BP_META[breakpoint].title.toLowerCase()}. Only
              tile types listed in the plugin&apos;s <code>overlap</code> option should overlap.
            </Text>
          </Flex>
        </Card>
      )}

      {selectedTile && tileByKey.get(selectedTile.key) && (
        <Inspector
          tile={selectedTile}
          info={tileByKey.get(selectedTile.key)!}
          readOnly={readOnly}
          onChange={(placement) => place(selectedTile.key, placement)}
          onReset={() => onOp({ type: "reset", key: selectedTile.key, breakpoint })}
        />
      )}

      {breakpoint === "mobile" && tiles.length > 1 && (
        <Card padding={3} radius={2} border>
          <Stack gap={3}>
            <Flex align="center" gap={2}>
              <Box flex={1}>
                <Text size={1} weight="medium">
                  Mobile stack order
                </Text>
              </Box>
              <Button
                mode="bleed"
                fontSize={1}
                padding={2}
                text="Use reading order"
                disabled={readOnly || !hasManualOrder}
                onClick={() => onOp({ type: "clearOrder" })}
              />
            </Flex>
            <Stack gap={1}>
              {order.map((key, i) => (
                <Flex key={key} align="center" gap={2}>
                  <Swatch hue={hues.get(key) ?? 0} />
                  <Box flex={1}>
                    <Text size={1} textOverflow="ellipsis">
                      {tileByKey.get(key)?.label ?? key}
                    </Text>
                  </Box>
                  <Button
                    mode="bleed"
                    padding={2}
                    icon={ArrowUpIcon}
                    aria-label="Move up"
                    disabled={readOnly || i === 0}
                    onClick={() => onOp({ type: "reorder", keys: moveInOrder(order, key, -1) })}
                  />
                  <Button
                    mode="bleed"
                    padding={2}
                    icon={ArrowDownIcon}
                    aria-label="Move down"
                    disabled={readOnly || i === order.length - 1}
                    onClick={() => onOp({ type: "reorder", keys: moveInOrder(order, key, 1) })}
                  />
                </Flex>
              ))}
            </Stack>
            <Text size={0} muted>
              Applies to tiles that are auto-placed on mobile.
            </Text>
          </Stack>
        </Card>
      )}

      {tiles.length > 0 && (
        <Stack gap={2}>
          <Text size={1} weight="medium">
            Reflow preview
          </Text>
          <Flex gap={3} align="flex-start">
            {BREAKPOINTS.map((bp) => (
              <MiniGrid
                key={bp}
                title={BP_META[bp].title}
                columns={columns[bp]}
                tiles={bp === breakpoint ? current : layout[bp]}
                hues={hues}
                selected={bp === breakpoint}
                flex={bp === "desktop" ? 3 : bp === "tablet" ? 2 : 1}
                onSelect={() => setBreakpoint(bp)}
              />
            ))}
          </Flex>
        </Stack>
      )}

      {orphans.length > 0 && (
        <Card padding={3} radius={2} tone="caution" border>
          <Flex gap={3} align="center">
            <Box flex={1}>
              <Text size={1}>
                {orphans.length} saved{" "}
                {orphans.length === 1 ? "placement belongs" : "placements belong"} to deleted tiles.
              </Text>
            </Box>
            <Button
              mode="ghost"
              fontSize={1}
              padding={2}
              text="Clean up"
              disabled={readOnly}
              onClick={() => onOp({ type: "removeOrphans", keys: orphans })}
            />
          </Flex>
        </Card>
      )}
    </Stack>
  );
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface CanvasTileProps {
  tile: ResolvedTile;
  info: EditorTile;
  hue: number;
  selected: boolean;
  dragging: boolean;
  conflict: boolean;
  readOnly?: boolean;
  onPointerDown: (e: PointerEvent) => void;
  onResizeStart: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onFocus: () => void;
}

function CanvasTile({
  tile,
  info,
  hue,
  selected,
  dragging,
  conflict,
  readOnly,
  onPointerDown,
  onResizeStart,
  onPointerMove,
  onPointerUp,
  onKeyDown,
  onFocus,
}: CanvasTileProps) {
  const theme = useTheme_v2();
  const p = tile.placement;
  const accent = `hsl(${hue} 70% 58%)`;
  const outline = conflict
    ? theme.color.selectable.critical.enabled.fg
    : selected
      ? theme.color.focusRing
      : accent;

  const style: CSSProperties = {
    gridArea: `${p.row} / ${p.col} / span ${p.rowSpan} / span ${p.colSpan}`,
    zIndex: p.layer + 1 + (dragging ? 20 : selected ? 10 : 0),
    position: "relative",
    overflow: "hidden",
    borderRadius: 6,
    background: info.thumbnail
      ? `linear-gradient(180deg, transparent 35%, rgb(0 0 0 / 0.65)), center / cover no-repeat url("${info.thumbnail}")`
      : `hsl(${hue} 70% 58% / ${tile.auto ? 0.12 : 0.22})`,
    border: `${selected || conflict ? 2 : 1}px ${tile.auto ? "dashed" : "solid"} ${outline}`,
    boxShadow: dragging ? "0 10px 30px rgb(0 0 0 / 0.25)" : undefined,
    cursor: readOnly ? "default" : dragging ? "grabbing" : "grab",
    outline: "none",
    opacity: dragging ? 0.92 : 1,
    alignSelf: "stretch",
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${info.label}, column ${p.col} span ${p.colSpan}, row ${p.row} span ${p.rowSpan}${tile.auto ? ", auto-placed" : ""}`}
      aria-pressed={selected}
      data-tile-key={tile.key}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
    >
      <Flex direction="column" justify="flex-end" padding={2} style={{ height: "100%" }}>
        <Stack gap={2}>
          <Text
            size={1}
            weight="semibold"
            textOverflow="ellipsis"
            style={info.thumbnail ? { color: "white" } : undefined}
          >
            {info.label}
          </Text>
          <Flex gap={1} wrap="wrap">
            <Text
              size={0}
              muted
              style={info.thumbnail ? { color: "rgb(255 255 255 / 0.8)" } : undefined}
            >
              {info.typeTitle}
            </Text>
            {tile.auto && (
              <Badge fontSize={0} padding={1} tone="default">
                auto
              </Badge>
            )}
            {p.layer > 0 && (
              <Badge fontSize={0} padding={1} tone="primary">
                layer {p.layer}
              </Badge>
            )}
          </Flex>
        </Stack>
      </Flex>
      {!readOnly && (
        <div
          aria-hidden
          data-resize-handle
          onPointerDown={onResizeStart}
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            width: 16,
            height: 16,
            cursor: "nwse-resize",
            background: `linear-gradient(135deg, transparent 50%, ${outline} 50%)`,
          }}
        />
      )}
    </div>
  );
}

interface InspectorProps {
  tile: ResolvedTile;
  info: EditorTile;
  readOnly?: boolean;
  onChange: (placement: ResolvedPlacement) => void;
  onReset: () => void;
}

function Inspector({ tile, info, readOnly, onChange, onReset }: InspectorProps) {
  const p = tile.placement;
  const set = (patch: Partial<ResolvedPlacement>) => onChange({ ...p, ...patch });

  return (
    <Card padding={3} radius={2} border>
      <Flex gap={4} align="center" wrap="wrap">
        <Stack gap={2} flex={1} style={{ minWidth: 160 }}>
          <Text size={1} weight="semibold" textOverflow="ellipsis">
            {info.label}
          </Text>
          <Text size={1} muted>
            Col {p.col} · span {p.colSpan} &nbsp;/&nbsp; Row {p.row} · span {p.rowSpan}
          </Text>
        </Stack>
        <Stack gap={2}>
          <Text size={0} muted>
            Layer
          </Text>
          <Flex align="center" gap={1}>
            <Button
              mode="ghost"
              padding={2}
              text="−"
              aria-label="Send backward"
              disabled={readOnly || p.layer === 0}
              onClick={() => set({ layer: p.layer - 1 })}
            />
            <Box paddingX={2}>
              <Text size={1}>{p.layer}</Text>
            </Box>
            <Button
              mode="ghost"
              padding={2}
              text="+"
              aria-label="Bring forward"
              disabled={readOnly || p.layer === MAX_LAYER}
              onClick={() => set({ layer: p.layer + 1 })}
            />
          </Flex>
        </Stack>
        <AlignSelect
          label="Vertical"
          value={p.align}
          readOnly={readOnly}
          onChange={(align) => set({ align })}
        />
        <AlignSelect
          label="Horizontal"
          value={p.justify}
          readOnly={readOnly}
          onChange={(justify) => set({ justify })}
        />
        <Button
          mode="bleed"
          fontSize={1}
          padding={2}
          icon={ResetIcon}
          text="Auto"
          title="Let this breakpoint place the tile automatically"
          disabled={readOnly || tile.auto}
          onClick={onReset}
        />
      </Flex>
    </Card>
  );
}

function AlignSelect({
  label,
  value,
  readOnly,
  onChange,
}: {
  label: string;
  value: AlignToken;
  readOnly?: boolean;
  onChange: (value: AlignToken) => void;
}) {
  return (
    <Stack gap={2}>
      <Text size={0} muted>
        {label}
      </Text>
      <Select
        fontSize={1}
        padding={2}
        value={value}
        disabled={readOnly}
        aria-label={`${label} alignment`}
        onChange={(e) => onChange(e.currentTarget.value as AlignToken)}
      >
        {ALIGN_TOKENS.map((token) => (
          <option key={token} value={token}>
            {ALIGN_LABELS[token]}
          </option>
        ))}
      </Select>
    </Stack>
  );
}

function MiniGrid({
  title,
  columns,
  tiles,
  hues,
  selected,
  flex,
  onSelect,
}: {
  title: string;
  columns: number;
  tiles: ResolvedTile[];
  hues: Map<string, number>;
  selected: boolean;
  flex: number;
  onSelect: () => void;
}) {
  const rows = Math.max(rowCount(tiles), 1);
  return (
    <Card
      as="button"
      type="button"
      onClick={onSelect}
      padding={2}
      radius={2}
      border
      tone={selected ? "primary" : "default"}
      style={{ flex, minWidth: 0, cursor: "pointer", textAlign: "left" }}
    >
      <Stack gap={2}>
        <Text size={0} muted>
          {title}
        </Text>
        <div
          aria-hidden
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, 10px)`,
            gap: 2,
          }}
        >
          {tiles.map(({ key, placement: p }) => (
            <div
              key={key}
              style={{
                gridArea: `${p.row} / ${p.col} / span ${p.rowSpan} / span ${p.colSpan}`,
                zIndex: p.layer,
                background: `hsl(${hues.get(key) ?? 0} 70% 58% / 0.85)`,
                borderRadius: 2,
              }}
            />
          ))}
        </div>
      </Stack>
    </Card>
  );
}

function Swatch({ hue }: { hue: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: 10,
        height: 10,
        borderRadius: 3,
        flex: "none",
        background: `hsl(${hue} 70% 58%)`,
      }}
    />
  );
}

function samePlacement(a: ResolvedPlacement, b: ResolvedPlacement): boolean {
  return a.col === b.col && a.row === b.row && a.colSpan === b.colSpan && a.rowSpan === b.rowSpan;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}
