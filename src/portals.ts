import OBR, {
  buildLabel,
  buildLight,
  buildShape,
  isImage,
  isLight,
  isShape,
  Item,
  Layer,
  Permission,
  Vector2,
} from "@owlbear-rodeo/sdk";

export const EXTENSION_ID = "com.owlbear.portals";
export const PORTAL_META_KEY = `${EXTENSION_ID}/portal`;
export const PEEK_LIGHT_ID = `${EXTENSION_ID}/peek-light`;
export const PEEK_LABEL_ID = `${EXTENSION_ID}/peek-label`;

export interface PortalMetadata {
  label: string;
  partnerId: string | null; // Strictly 1-to-1 bidirectional link
  sizeCells: number; // e.g. 3 for 3x3
  maxVisionCells: number; // Dynamic Fog vision cap through the portal
  color: string;
  locked: boolean; // Manual GM lock only
  autoTrigger?: boolean; // Trap mode: teleport immediately on step
  charges?: number | null; // null/undefined = infinite, >= 0 = remaining uses
  maxCharges?: number | null; // Original finite charge count for quick GM recharge
  requiredKey?: string; // Optional keyword required in unit name/description/label text
}

export interface PortalInfoContext {
  portal: Item;
  meta: PortalMetadata;
  partner: Item | null;
  partnerMeta: PortalMetadata | null;
  distanceCells: number | null;
  directionArrow: string;
  unitsOnPad: Item[];
  rootUnitsOnPad: Item[];
}

export interface ActivePortalContext {
  unit: Item;
  sourcePortal: Item;
  sourceMeta: PortalMetadata;
  destPortal: Item;
  destMeta: PortalMetadata;
  destCenter: Vector2;
  tokenVisionCells: number | null;
  effectiveVisionCells: number;
  hasRequiredKey: boolean;
  hasCharges: boolean;
}

const PORTAL_COLORS = [
  "#8b5cf6",
  "#06b6d4",
  "#f59e0b",
  "#ec4899",
  "#10b981",
];

const LAYER_PERMISSIONS: Partial<
  Record<Layer, { create: Permission; delete: Permission }>
> = {
  FOG: { create: "FOG_CREATE", delete: "FOG_DELETE" },
  MAP: { create: "MAP_CREATE", delete: "MAP_DELETE" },
  PROP: { create: "PROP_CREATE", delete: "PROP_DELETE" },
  MOUNT: { create: "MOUNT_CREATE", delete: "MOUNT_DELETE" },
  CHARACTER: { create: "CHARACTER_CREATE", delete: "CHARACTER_DELETE" },
  ATTACHMENT: { create: "ATTACHMENT_CREATE", delete: "ATTACHMENT_DELETE" },
  NOTE: { create: "NOTE_CREATE", delete: "NOTE_DELETE" },
  DRAWING: { create: "DRAWING_CREATE", delete: "DRAWING_DELETE" },
  RULER: { create: "RULER_CREATE", delete: "RULER_DELETE" },
  POINTER: { create: "POINTER_CREATE", delete: "POINTER_DELETE" },
  TEXT: { create: "TEXT_CREATE", delete: "TEXT_DELETE" },
};

let isTeleporting = false;
// Tracks unitId -> portalId where the unit arrived; re-armed once the unit leaves that pad's bounds.
const arrivedOnPortal = new Map<string, string>();

export function getPortalMeta(item: Item): PortalMetadata | null {
  const raw = item.metadata?.[PORTAL_META_KEY];
  if (
    raw &&
    typeof raw === "object" &&
    "sizeCells" in raw &&
    "maxVisionCells" in raw
  ) {
    return raw as PortalMetadata;
  }
  return null;
}

export function getEffectiveCharges(
  meta: PortalMetadata,
  partnerMeta?: PortalMetadata | null
): number | null {
  const a =
    meta.charges !== undefined && meta.charges !== null ? meta.charges : null;
  const b =
    partnerMeta?.charges !== undefined && partnerMeta?.charges !== null
      ? partnerMeta.charges
      : null;
  if (a !== null && b !== null) return Math.min(a, b);
  return a ?? b;
}

function stripPortalPrefix(label: string): string {
  return label.replace(/^\[(LOCKED|DEPLETED)\]\s*/i, "");
}

function applyPortalVisual(
  item: Item,
  meta: PortalMetadata,
  isDepleted: boolean
): void {
  const baseName = stripPortalPrefix(meta.label);
  if (meta.locked) {
    item.name = `[LOCKED] ${baseName}`;
  } else if (isDepleted) {
    item.name = `[DEPLETED] ${baseName}`;
  } else {
    item.name = baseName;
  }

  if (isShape(item)) {
    const blocked = meta.locked || isDepleted;
    item.style.strokeColor = blocked ? "#ef4444" : meta.color;
    item.style.fillColor = blocked ? "#ef4444" : meta.color;
    item.style.fillOpacity = blocked ? 0.14 : 0.22;
  }
}

export async function getAllPortals(includeHidden = false): Promise<Item[]> {
  const allowHidden = includeHidden || (await OBR.player.getRole()) === "GM";
  return OBR.scene.items.getItems(
    (item) => getPortalMeta(item) !== null && (allowHidden || item.visible)
  );
}

export function unitHasKey(unit: Item, requiredKey?: string): boolean {
  const key = requiredKey?.trim().toLowerCase();
  if (!key) return true;
  const name = (unit.name || "").toLowerCase();
  const desc = (unit.description || "").toLowerCase();
  const plainText = isImage(unit)
    ? (unit.text?.plainText || "").toLowerCase()
    : "";
  return name.includes(key) || desc.includes(key) || plainText.includes(key);
}

export function getRootUnitsOnPad(
  unitsOnPad: Item[],
  allItems?: Item[]
): Item[] {
  const onPadIds = new Set(unitsOnPad.map((u) => u.id));
  const itemById = allItems ? new Map(allItems.map((i) => [i.id, i])) : null;

  return unitsOnPad.filter((unit) => {
    let parentId = unit.attachedTo;
    const visited = new Set<string>([unit.id]);
    while (parentId && !visited.has(parentId)) {
      if (onPadIds.has(parentId)) return false;
      visited.add(parentId);
      parentId = itemById?.get(parentId)?.attachedTo;
    }
    return true;
  });
}

export function isSuppressedByArrival(
  unitId: string,
  portalId: string
): boolean {
  return arrivedOnPortal.get(unitId) === portalId;
}

export function clearArrivalSuppression(): void {
  arrivedOnPortal.clear();
}

export async function pruneArrivalSuppression(): Promise<void> {
  if (arrivedOnPortal.size === 0) return;

  const entries = Array.from(arrivedOnPortal.entries());
  const neededIds = new Set<string>();
  for (const [uid, pid] of entries) {
    neededIds.add(uid);
    neededIds.add(pid);
  }

  const items = await OBR.scene.items.getItems((i) => neededIds.has(i.id));
  const existingIds = new Set(items.map((i) => i.id));

  for (const [uid, pid] of entries) {
    if (!existingIds.has(uid) || !existingIds.has(pid)) {
      arrivedOnPortal.delete(uid);
      continue;
    }
    const [ub, pb] = await Promise.all([
      OBR.scene.items.getItemBounds([uid]),
      OBR.scene.items.getItemBounds([pid]),
    ]);
    const inside =
      ub.center.x >= pb.min.x &&
      ub.center.x <= pb.max.x &&
      ub.center.y >= pb.min.y &&
      ub.center.y <= pb.max.y;
    if (!inside) {
      arrivedOnPortal.delete(uid);
    }
  }
}

/**
 * Spawns a strictly 1-to-1 paired portal pad set (A <-> B) near the current viewport center.
 */
export async function spawnPortalPair(params: {
  baseName: string;
  defaultName: string;
  sizeCells: number;
  maxVisionCells: number;
  autoTrigger: boolean;
  charges: number | null;
  requiredKey: string;
}): Promise<void> {
  const dpi = await OBR.scene.grid.getDpi();
  const existing = await getAllPortals(true);
  const color =
    PORTAL_COLORS[Math.floor(existing.length / 2) % PORTAL_COLORS.length];
  const pairNum = Math.floor(existing.length / 2) + 1;
  const fallbackBase = params.defaultName.trim() || "Portal";
  const labelBase = params.baseName.trim() || `${fallbackBase} ${pairNum}`;

  const [vpW, vpH, vpPos, vpScale] = await Promise.all([
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
    OBR.viewport.getPosition(),
    OBR.viewport.getScale(),
  ]);

  const centerWorld = {
    x: (-vpPos.x + vpW / 2) / vpScale,
    y: (-vpPos.y + vpH / 2) / vpScale,
  };

  const sizePx = params.sizeCells * dpi;
  const idA = crypto.randomUUID();
  const idB = crypto.randomUUID();
  const offset = Math.max(sizePx * 1.4, dpi * 4);
  const isEven = params.sizeCells % 2 === 0;

  const posA = await OBR.scene.grid.snapPosition(
    { x: centerWorld.x - offset / 2, y: centerWorld.y },
    1,
    isEven,
    !isEven
  );
  const posB = await OBR.scene.grid.snapPosition(
    { x: centerWorld.x + offset / 2, y: centerWorld.y },
    1,
    isEven,
    !isEven
  );

  const normalizedKey = params.requiredKey.trim() || undefined;
  const maxCharges = params.charges !== null ? params.charges : undefined;

  const metaA: PortalMetadata = {
    label: `${labelBase} A`,
    partnerId: idB,
    sizeCells: params.sizeCells,
    maxVisionCells: params.maxVisionCells,
    color,
    locked: false,
    autoTrigger: params.autoTrigger,
    charges: params.charges,
    maxCharges,
    requiredKey: normalizedKey,
  };
  const metaB: PortalMetadata = {
    label: `${labelBase} B`,
    partnerId: idA,
    sizeCells: params.sizeCells,
    maxVisionCells: params.maxVisionCells,
    color,
    locked: false,
    autoTrigger: params.autoTrigger,
    charges: params.charges,
    maxCharges,
    requiredKey: normalizedKey,
  };

  const padA = buildShape()
    .id(idA)
    .name(metaA.label)
    .shapeType("RECTANGLE")
    .width(sizePx)
    .height(sizePx)
    .position({ x: posA.x - sizePx / 2, y: posA.y - sizePx / 2 })
    .layer("PROP")
    .fillColor(color)
    .fillOpacity(0.22)
    .strokeColor(color)
    .strokeWidth(4)
    .metadata({ [PORTAL_META_KEY]: metaA })
    .build();

  const padB = buildShape()
    .id(idB)
    .name(metaB.label)
    .shapeType("RECTANGLE")
    .width(sizePx)
    .height(sizePx)
    .position({ x: posB.x - sizePx / 2, y: posB.y - sizePx / 2 })
    .layer("PROP")
    .fillColor(color)
    .fillOpacity(0.22)
    .strokeColor(color)
    .strokeWidth(4)
    .metadata({ [PORTAL_META_KEY]: metaB })
    .build();

  await OBR.scene.items.addItems([padA, padB]);
}

export async function togglePairLock(
  idA: string,
  idB: string | null,
  locked: boolean
): Promise<void> {
  const ids = idB ? [idA, idB] : [idA];
  const current = await OBR.scene.items.getItems((i) => ids.includes(i.id));
  const metas = current
    .map((i) => getPortalMeta(i))
    .filter((m): m is PortalMetadata => m !== null);
  const isDepleted = metas.some((m) => m.charges === 0);

  await OBR.scene.items.updateItems(ids, (draft) => {
    for (const item of draft) {
      const meta = getPortalMeta(item);
      if (!meta) continue;
      meta.locked = locked;
      applyPortalVisual(item, meta, isDepleted);
    }
  });
}

export async function rechargePair(
  idA: string,
  idB: string | null
): Promise<void> {
  const ids = idB ? [idA, idB] : [idA];
  const current = await OBR.scene.items.getItems((i) => ids.includes(i.id));
  let restored = 1;
  for (const item of current) {
    const meta = getPortalMeta(item);
    if (meta?.maxCharges && meta.maxCharges > 0) {
      restored = meta.maxCharges;
      break;
    }
  }

  await OBR.scene.items.updateItems(ids, (draft) => {
    for (const item of draft) {
      const meta = getPortalMeta(item);
      if (!meta) continue;
      meta.charges = restored;
      meta.maxCharges = restored;
      meta.locked = false;
      applyPortalVisual(item, meta, false);
    }
  });
}

function getDirectionArrow(dx: number, dy: number): string {
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle >= -22.5 && angle < 22.5) return "→";
  if (angle >= 22.5 && angle < 67.5) return "↘";
  if (angle >= 67.5 && angle < 112.5) return "↓";
  if (angle >= 112.5 && angle < 157.5) return "↙";
  if (angle >= -67.5 && angle < -22.5) return "↗";
  if (angle >= -112.5 && angle < -67.5) return "↑";
  if (angle >= -157.5 && angle < -112.5) return "↖";
  return "←";
}

export async function inspectSelectedPortal(): Promise<PortalInfoContext | null> {
  const [role, selection, allItems, dpi] = await Promise.all([
    OBR.player.getRole(),
    OBR.player.getSelection(),
    OBR.scene.items.getItems(),
    OBR.scene.grid.getDpi(),
  ]);
  if (!selection || selection.length !== 1) return null;

  const isGm = role === "GM";
  const portal = allItems.find(
    (i) => i.id === selection[0] && getPortalMeta(i) !== null
  );
  if (!portal || (!isGm && !portal.visible)) return null;
  const meta = getPortalMeta(portal);
  if (!meta) return null;

  const rawPartner = meta.partnerId
    ? allItems.find(
        (i) =>
          i.id === meta.partnerId &&
          getPortalMeta(i) !== null &&
          (isGm || i.visible)
      ) ?? null
    : null;
  const rawPartnerMeta = rawPartner ? getPortalMeta(rawPartner) : null;
  // Enforce strict mutual 1-to-1 link
  const partner =
    rawPartner && rawPartnerMeta && rawPartnerMeta.partnerId === portal.id
      ? rawPartner
      : null;
  const partnerMeta = partner ? rawPartnerMeta : null;

  const pBounds = await OBR.scene.items.getItemBounds([portal.id]);
  let distanceCells: number | null = null;
  let directionArrow = "•";

  if (partner) {
    const destBounds = await OBR.scene.items.getItemBounds([partner.id]);
    const dx = destBounds.center.x - pBounds.center.x;
    const dy = destBounds.center.y - pBounds.center.y;
    directionArrow = getDirectionArrow(dx, dy);
    distanceCells = Math.round((Math.hypot(dx, dy) / dpi) * 10) / 10;
  }

  const charTokens = allItems.filter(
    (i) =>
      (i.layer === "CHARACTER" || i.layer === "MOUNT") &&
      getPortalMeta(i) === null
  );
  const unitsOnPad: Item[] = [];
  for (const unit of charTokens) {
    const ub = await OBR.scene.items.getItemBounds([unit.id]);
    if (
      ub.center.x >= pBounds.min.x &&
      ub.center.x <= pBounds.max.x &&
      ub.center.y >= pBounds.min.y &&
      ub.center.y <= pBounds.max.y
    ) {
      unitsOnPad.push(unit);
    }
  }

  const rootUnitsOnPad = getRootUnitsOnPad(unitsOnPad, allItems);

  return {
    portal,
    meta,
    partner,
    partnerMeta,
    distanceCells,
    directionArrow,
    unitsOnPad,
    rootUnitsOnPad,
  };
}

export async function focusCameraOnPortal(portalId: string): Promise<void> {
  const [bounds, dpi] = await Promise.all([
    OBR.scene.items.getItemBounds([portalId]),
    OBR.scene.grid.getDpi(),
  ]);
  const pad = Math.max(dpi * 4, bounds.width * 1.2);
  await OBR.viewport.animateToBounds({
    min: { x: bounds.center.x - pad, y: bounds.center.y - pad },
    max: { x: bounds.center.x + pad, y: bounds.center.y + pad },
    center: bounds.center,
    width: pad * 2,
    height: pad * 2,
  });
}

interface ReparentUpdate {
  id: string;
  attachedTo: string;
  shiftPos: boolean;
}

interface ClonePlan {
  unit: Item;
  newUnitId: string;
  clonedUnit: Item;
  clonedAttachments: Item[];
  reparentUpdates: ReparentUpdate[];
}

function buildClonePlan(
  unit: Item,
  rawAttachments: Item[],
  dx: number,
  dy: number
): ClonePlan {
  const newUnitId = crypto.randomUUID();
  const clonedUnit: Item = {
    ...unit,
    id: newUnitId,
    position: {
      x: unit.position.x + dx,
      y: unit.position.y + dy,
    },
  };

  // Deduplicate attachments and index by parent ID for BFS traversal.
  const uniqueAtts = new Map<string, Item>();
  for (const att of rawAttachments) {
    if (att.id === unit.id) continue;
    uniqueAtts.set(att.id, att);
  }

  const byParent = new Map<string, Item[]>();
  for (const att of uniqueAtts.values()) {
    if (!att.attachedTo) continue;
    const list = byParent.get(att.attachedTo);
    if (list) {
      list.push(att);
    } else {
      byParent.set(att.attachedTo, [att]);
    }
  }

  const idMap = new Map<string, string>([[unit.id, newUnitId]]);
  const clonedAttachments: Item[] = [];
  const reparentUpdates: ReparentUpdate[] = [];
  const visited = new Set<string>([unit.id]);
  const queue: Array<{ id: string; keptAlive: boolean }> = [
    { id: unit.id, keptAlive: false },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = byParent.get(current.id) ?? [];

    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);

      const skipDelete = Boolean(
        child.disableAttachmentBehavior?.includes("DELETE")
      );
      if (current.keptAlive || skipDelete) {
        // Parent survived deletion or this attachment resists DELETE: keep it instead of duplicating.
        idMap.set(child.id, child.id);
        if (!current.keptAlive) {
          const newParentId = idMap.get(current.id);
          if (newParentId) {
            reparentUpdates.push({
              id: child.id,
              attachedTo: newParentId,
              shiftPos: !child.disableAttachmentBehavior?.includes("POSITION"),
            });
          }
        }
        queue.push({ id: child.id, keptAlive: true });
        continue;
      }

      const newAttId = crypto.randomUUID();
      const newParentId = idMap.get(current.id) ?? newUnitId;
      idMap.set(child.id, newAttId);

      clonedAttachments.push({
        ...child,
        id: newAttId,
        attachedTo: newParentId,
        position: {
          x: child.position.x + dx,
          y: child.position.y + dy,
        },
      });
      queue.push({ id: child.id, keptAlive: false });
    }
  }

  return {
    unit,
    newUnitId,
    clonedUnit,
    clonedAttachments,
    reparentUpdates,
  };
}

async function canCloneAndDelete(
  items: Item[],
  role: "GM" | "PLAYER",
  myId: string,
  permCache: Map<Permission, boolean>
): Promise<boolean> {
  if (role === "GM") return true;

  const hasPerm = async (perm: Permission): Promise<boolean> => {
    const cached = permCache.get(perm);
    if (cached !== undefined) return cached;
    try {
      const allowed = await OBR.player.hasPermission(perm);
      permCache.set(perm, allowed);
      return allowed;
    } catch {
      permCache.set(perm, false);
      return false;
    }
  };

  for (const item of items) {
    const layerPerms = LAYER_PERMISSIONS[item.layer];
    if (!layerPerms) return false;
    if (!(await hasPerm(layerPerms.delete))) return false;
    if (!(await hasPerm(layerPerms.create))) return false;
    if (item.layer === "CHARACTER" && item.createdUserId !== myId) {
      if (await hasPerm("CHARACTER_OWNER_ONLY")) return false;
    }
  }

  return true;
}

async function applyReparentUpdates(
  updates: ReparentUpdate[],
  dx: number,
  dy: number
): Promise<void> {
  if (updates.length === 0) return;
  const updateMap = new Map(updates.map((u) => [u.id, u]));
  try {
    await OBR.scene.items.updateItems(
      updates.map((u) => u.id),
      (draft) => {
        for (const item of draft) {
          const u = updateMap.get(item.id);
          if (!u) continue;
          item.attachedTo = u.attachedTo;
          if (u.shiftPos) {
            item.position = {
              x: item.position.x + dx,
              y: item.position.y + dy,
            };
          }
        }
      }
    );
  } catch (err) {
    console.error("Failed to reparent DELETE-protected attachments:", err);
  }
}

async function moveItemsAndVerify(
  items: Item[],
  dx: number,
  dy: number,
  destPortalId: string
): Promise<string[]> {
  if (items.length === 0) return [];
  const ids = items.map((i) => i.id);
  const oldPosMap = new Map<string, Vector2>(
    items.map((i) => [i.id, { x: i.position.x, y: i.position.y }])
  );

  for (const id of ids) {
    arrivedOnPortal.set(id, destPortalId);
  }

  try {
    await OBR.scene.items.updateItems(ids, (draft) => {
      for (const item of draft) {
        item.position = {
          x: item.position.x + dx,
          y: item.position.y + dy,
        };
      }
    });
  } catch (err) {
    console.error("Fallback move failed:", err);
    for (const id of ids) {
      arrivedOnPortal.delete(id);
    }
    return [];
  }

  const afterItems = await OBR.scene.items.getItems((i) => ids.includes(i.id));
  const afterMap = new Map(afterItems.map((i) => [i.id, i]));
  const movedIds: string[] = [];

  for (const id of ids) {
    const after = afterMap.get(id);
    const oldPos = oldPosMap.get(id);
    const moved =
      after && oldPos
        ? Math.hypot(after.position.x - oldPos.x, after.position.y - oldPos.y) >
          1
        : false;
    if (moved) {
      movedIds.push(id);
    } else {
      arrivedOnPortal.delete(id);
    }
  }

  return movedIds;
}

async function consumePairCharge(
  idA: string,
  idB: string | null,
  amount = 1
): Promise<void> {
  if (amount <= 0) return;
  const ids = idB ? [idA, idB] : [idA];
  try {
    const current = await OBR.scene.items.getItems((i) => ids.includes(i.id));
    let willDeplete = false;
    for (const item of current) {
      const meta = getPortalMeta(item);
      if (!meta || meta.charges === undefined || meta.charges === null) continue;
      if (Math.max(0, meta.charges - amount) === 0) {
        willDeplete = true;
      }
    }

    await OBR.scene.items.updateItems(ids, (draft) => {
      for (const item of draft) {
        const meta = getPortalMeta(item);
        if (!meta || meta.charges === undefined || meta.charges === null) {
          continue;
        }
        meta.charges = Math.max(0, meta.charges - amount);
        if (willDeplete || meta.charges === 0) {
          applyPortalVisual(item, meta, true);
        }
      }
    });
  } catch (err) {
    console.error("Failed to consume portal charge:", err);
  }
}

export async function teleportAllUnitsOnPortal(
  info: PortalInfoContext
): Promise<void> {
  if (
    isTeleporting ||
    !info.partner ||
    !info.partnerMeta ||
    info.unitsOnPad.length === 0
  ) {
    return;
  }

  isTeleporting = true;
  try {
    const [role, myId, freshPortals, allItems] = await Promise.all([
      OBR.player.getRole(),
      OBR.player.getId(),
      OBR.scene.items.getItems(
        (i) => i.id === info.portal.id || i.id === info.partner!.id
      ),
      OBR.scene.items.getItems(),
    ]);
    const isGm = role === "GM";
    const sourcePortal = freshPortals.find((i) => i.id === info.portal.id);
    const destPortal = freshPortals.find((i) => i.id === info.partner!.id);
    const sourceMeta = sourcePortal ? getPortalMeta(sourcePortal) : null;
    const destMeta = destPortal ? getPortalMeta(destPortal) : null;

    if (
      !sourcePortal ||
      !destPortal ||
      !sourceMeta ||
      !destMeta ||
      sourceMeta.partnerId !== destPortal.id ||
      destMeta.partnerId !== sourcePortal.id
    ) {
      return;
    }
    if (!isGm && (!sourcePortal.visible || !destPortal.visible)) return;

    const isLocked = sourceMeta.locked || destMeta.locked;
    const effectiveCharges = getEffectiveCharges(sourceMeta, destMeta);
    const hasCharges = effectiveCharges === null || effectiveCharges > 0;
    if (!isGm && (isLocked || !hasCharges)) return;

    const rootUnits = getRootUnitsOnPad(info.unitsOnPad, allItems);
    const allById = new Map(allItems.map((i) => [i.id, i]));
    const freshRootUnits = rootUnits
      .map((u) => allById.get(u.id))
      .filter((u): u is Item => u !== undefined);

    const requiredKey = sourceMeta.requiredKey || destMeta.requiredKey;
    let eligible = isGm
      ? freshRootUnits
      : freshRootUnits.filter((u) => unitHasKey(u, requiredKey));
    if (!isGm && effectiveCharges !== null) {
      eligible = eligible.slice(0, effectiveCharges);
    }
    if (eligible.length === 0) return;

    const [srcBounds, destBounds] = await Promise.all([
      OBR.scene.items.getItemBounds([sourcePortal.id]),
      OBR.scene.items.getItemBounds([destPortal.id]),
    ]);
    const dx = destBounds.center.x - srcBounds.center.x;
    const dy = destBounds.center.y - srcBounds.center.y;

    const permCache = new Map<Permission, boolean>();
    const clonePlans: ClonePlan[] = [];
    const moveUnits: Item[] = [];

    for (const unit of eligible) {
      const attachments = await OBR.scene.items.getItemAttachments([unit.id]);
      const plan = buildClonePlan(unit, attachments, dx, dy);
      const allowClone = await canCloneAndDelete(
        [plan.unit, ...plan.clonedAttachments],
        role,
        myId,
        permCache
      );
      if (allowClone) {
        clonePlans.push(plan);
      } else {
        moveUnits.push(unit);
      }
    }

    const teleportedIds: string[] = [];

    if (clonePlans.length > 0) {
      const deleteIds = clonePlans.map((p) => p.unit.id);
      try {
        await OBR.scene.items.deleteItems(deleteIds);
      } catch (err) {
        console.error("Batch deleteItems failed:", err);
      }

      const survivedIds = new Set(
        (await OBR.scene.items.getItems((i) => deleteIds.includes(i.id))).map(
          (i) => i.id
        )
      );

      const deletedPlans: ClonePlan[] = [];
      for (const plan of clonePlans) {
        if (survivedIds.has(plan.unit.id)) {
          // Do not clone originals that survived deletion to prevent duplication.
          moveUnits.push(plan.unit);
        } else {
          deletedPlans.push(plan);
        }
      }

      if (deletedPlans.length > 0) {
        const toAdd: Item[] = [];
        const reparentUpdates: ReparentUpdate[] = [];
        for (const plan of deletedPlans) {
          arrivedOnPortal.set(plan.newUnitId, destPortal.id);
          toAdd.push(plan.clonedUnit, ...plan.clonedAttachments);
          reparentUpdates.push(...plan.reparentUpdates);
        }

        try {
          await OBR.scene.items.addItems(toAdd);
          for (const plan of deletedPlans) {
            teleportedIds.push(plan.newUnitId);
          }
          await applyReparentUpdates(reparentUpdates, dx, dy);
        } catch (err) {
          console.error("Batch addItems failed:", err);
          for (const plan of deletedPlans) {
            arrivedOnPortal.delete(plan.newUnitId);
          }
        }
      }
    }

    if (moveUnits.length > 0) {
      const movedIds = await moveItemsAndVerify(
        moveUnits,
        dx,
        dy,
        destPortal.id
      );
      teleportedIds.push(...movedIds);
    }

    if (teleportedIds.length > 0) {
      try {
        await OBR.player.select(teleportedIds);
      } catch {
        // ignore selection errors
      }
      if (!isGm) {
        await consumePairCharge(
          sourcePortal.id,
          destPortal.id,
          teleportedIds.length
        );
      }
      await clearDestinationPeek();
      await focusCameraOnPortal(destPortal.id);
    }
  } finally {
    isTeleporting = false;
  }
}

export async function deletePortalPair(
  idA: string,
  idB: string | null
): Promise<void> {
  const ids = idB ? [idA, idB] : [idA];
  const deletedSet = new Set(ids);
  const allPortals = await getAllPortals(true);
  const danglingIds = allPortals
    .filter((p) => {
      if (deletedSet.has(p.id)) return false;
      const meta = getPortalMeta(p);
      return Boolean(meta?.partnerId && deletedSet.has(meta.partnerId));
    })
    .map((p) => p.id);

  await OBR.scene.items.deleteItems(ids);

  if (danglingIds.length > 0) {
    await OBR.scene.items.updateItems(danglingIds, (draft) => {
      for (const item of draft) {
        const meta = getPortalMeta(item);
        if (meta?.partnerId && deletedSet.has(meta.partnerId)) {
          meta.partnerId = null;
        }
      }
    });
  }
}

/**
 * Finds if the player's active unit (or right-clicked token) is standing inside a linked portal.
 */
export async function detectActivePortalForPlayer(
  preferredUnitId?: string
): Promise<ActivePortalContext | null> {
  const [role, myId, selection, allItems, dpi] = await Promise.all([
    OBR.player.getRole(),
    OBR.player.getId(),
    OBR.player.getSelection(),
    OBR.scene.items.getItems(),
    OBR.scene.grid.getDpi(),
  ]);

  const isGm = role === "GM";
  const portals = allItems.filter(
    (i) => getPortalMeta(i) !== null && (isGm || i.visible)
  );
  if (portals.length === 0) return null;

  const charTokens = allItems.filter(
    (i) =>
      (i.layer === "CHARACTER" || i.layer === "MOUNT") &&
      getPortalMeta(i) === null
  );

  let candidateUnits: Item[] = [];
  if (preferredUnitId) {
    candidateUnits = charTokens.filter((t) => t.id === preferredUnitId);
  } else if (selection && selection.length > 0) {
    candidateUnits = charTokens.filter((t) => selection.includes(t.id));
  }
  if (!preferredUnitId && candidateUnits.length === 0 && role === "PLAYER") {
    candidateUnits = charTokens.filter((t) => t.createdUserId === myId);
  }
  if (candidateUnits.length === 0) return null;

  for (const unit of candidateUnits) {
    const unitBounds = await OBR.scene.items.getItemBounds([unit.id]);
    const uc = unitBounds.center;

    for (const portal of portals) {
      const meta = getPortalMeta(portal);
      if (!meta || !meta.partnerId) continue;

      const dest = portals.find((p) => p.id === meta.partnerId);
      const destMeta = dest ? getPortalMeta(dest) : null;
      // Enforce strict mutual 1-to-1 link
      if (!dest || !destMeta || destMeta.partnerId !== portal.id) continue;

      const pBounds = await OBR.scene.items.getItemBounds([portal.id]);
      const inside =
        uc.x >= pBounds.min.x &&
        uc.x <= pBounds.max.x &&
        uc.y >= pBounds.min.y &&
        uc.y <= pBounds.max.y;

      if (inside) {
        const [destBounds, attachments] = await Promise.all([
          OBR.scene.items.getItemBounds([dest.id]),
          OBR.scene.items.getItemAttachments([unit.id]),
        ]);
        const lights = attachments.filter(isLight).filter((l) => l.visible);
        const maxLightPx =
          lights.length > 0
            ? Math.max(...lights.map((l) => l.attenuationRadius))
            : null;
        const tokenVisionCells =
          maxLightPx !== null ? Math.round((maxLightPx / dpi) * 10) / 10 : null;
        const effectiveVisionCells =
          tokenVisionCells !== null
            ? Math.min(tokenVisionCells, meta.maxVisionCells)
            : meta.maxVisionCells;
        const requiredKey = meta.requiredKey || destMeta.requiredKey;
        const hasRequiredKey = unitHasKey(unit, requiredKey);
        const effectiveCharges = getEffectiveCharges(meta, destMeta);
        const hasCharges = effectiveCharges === null || effectiveCharges > 0;

        return {
          unit,
          sourcePortal: portal,
          sourceMeta: meta,
          destPortal: dest,
          destMeta,
          destCenter: destBounds.center,
          tokenVisionCells,
          effectiveVisionCells,
          hasRequiredKey,
          hasCharges,
        };
      }
    }
  }

  return null;
}

export async function clearDestinationPeek(): Promise<void> {
  try {
    await OBR.scene.local.deleteItems([PEEK_LIGHT_ID, PEEK_LABEL_ID]);
  } catch {
    // ignore
  }
}

/**
 * Spawns a local Dynamic Fog LIGHT at the destination portal capped by both
 * the unit's Dynamic Fog vision radius and the portal's vision limit.
 */
export async function showDestinationPeek(
  ctx: ActivePortalContext
): Promise<void> {
  await clearDestinationPeek();

  const isGm = (await OBR.player.getRole()) === "GM";
  const isLocked = ctx.sourceMeta.locked || ctx.destMeta.locked;
  if (!isGm && (isLocked || !ctx.hasRequiredKey || !ctx.hasCharges)) return;
  if (ctx.effectiveVisionCells <= 0) return;

  const [dpi, destBounds] = await Promise.all([
    OBR.scene.grid.getDpi(),
    OBR.scene.items.getItemBounds([ctx.destPortal.id]),
  ]);

  const radiusPx = ctx.effectiveVisionCells * dpi;

  const peekLight = buildLight()
    .id(PEEK_LIGHT_ID)
    .name("Portal Destination Vision")
    .position(destBounds.center)
    .attenuationRadius(radiusPx)
    .sourceRadius(dpi * 0.45)
    .falloff(1)
    .lightType("PRIMARY")
    .layer("FOG")
    .visible(true)
    .build();

  const peekLabel = buildLabel()
    .id(PEEK_LABEL_ID)
    .plainText(`-> ${ctx.destMeta.label}`)
    .position({ x: destBounds.center.x, y: destBounds.min.y - 10 })
    .backgroundColor(ctx.destMeta.color)
    .backgroundOpacity(0.9)
    .fillColor("#ffffff")
    .cornerRadius(8)
    .pointerDirection("DOWN")
    .pointerWidth(10)
    .pointerHeight(10)
    .locked(true)
    .disableHit(true)
    .layer("TEXT")
    .build();

  await OBR.scene.local.addItems([peekLight, peekLabel]);
}

export async function peekCameraToDestination(
  ctx: ActivePortalContext
): Promise<void> {
  const destBounds = await OBR.scene.items.getItemBounds([ctx.destPortal.id]);
  const dpi = await OBR.scene.grid.getDpi();
  const pad = Math.max(dpi * 4, ctx.effectiveVisionCells * dpi * 1.1);
  await OBR.viewport.animateToBounds({
    min: { x: destBounds.center.x - pad, y: destBounds.center.y - pad },
    max: { x: destBounds.center.x + pad, y: destBounds.center.y + pad },
    center: destBounds.center,
    width: pad * 2,
    height: pad * 2,
  });
}

export async function returnCameraToUnit(unitId: string): Promise<void> {
  const bounds = await OBR.scene.items.getItemBounds([unitId]);
  const dpi = await OBR.scene.grid.getDpi();
  const pad = dpi * 5;
  await OBR.viewport.animateToBounds({
    min: { x: bounds.center.x - pad, y: bounds.center.y - pad },
    max: { x: bounds.center.x + pad, y: bounds.center.y + pad },
    center: bounds.center,
    width: pad * 2,
    height: pad * 2,
  });
}

/**
 * Teleports the unit from sourcePortal to destPortal by spawning an exact clone
 * (plus its attachment tree such as Dynamic Fog lights) at the destination and
 * removing the old instance so Dynamic Fog never computes a wall-colliding path.
 * Falls back to moving the unit in place when delete/create permissions are missing.
 */
export async function teleportUnit(ctx: ActivePortalContext): Promise<void> {
  if (isTeleporting) return;
  isTeleporting = true;

  try {
    const [role, myId, freshItems] = await Promise.all([
      OBR.player.getRole(),
      OBR.player.getId(),
      OBR.scene.items.getItems(
        (i) =>
          i.id === ctx.unit.id ||
          i.id === ctx.sourcePortal.id ||
          i.id === ctx.destPortal.id
      ),
    ]);

    const unit = freshItems.find((i) => i.id === ctx.unit.id);
    const sourcePortal = freshItems.find((i) => i.id === ctx.sourcePortal.id);
    const destPortal = freshItems.find((i) => i.id === ctx.destPortal.id);
    const sourceMeta = sourcePortal ? getPortalMeta(sourcePortal) : null;
    const destMeta = destPortal ? getPortalMeta(destPortal) : null;

    if (
      !unit ||
      !sourcePortal ||
      !destPortal ||
      !sourceMeta ||
      !destMeta ||
      sourceMeta.partnerId !== destPortal.id ||
      destMeta.partnerId !== sourcePortal.id
    ) {
      return;
    }

    const isGm = role === "GM";
    if (!isGm && (!sourcePortal.visible || !destPortal.visible)) return;

    const isLocked = sourceMeta.locked || destMeta.locked;
    const effectiveCharges = getEffectiveCharges(sourceMeta, destMeta);
    const hasCharges = effectiveCharges === null || effectiveCharges > 0;
    const requiredKey = sourceMeta.requiredKey || destMeta.requiredKey;
    const hasKey = unitHasKey(unit, requiredKey);

    if (!isGm && (isLocked || !hasCharges || !hasKey)) return;

    const [srcBounds, destBounds, attachments] = await Promise.all([
      OBR.scene.items.getItemBounds([sourcePortal.id]),
      OBR.scene.items.getItemBounds([destPortal.id]),
      OBR.scene.items.getItemAttachments([unit.id]),
    ]);

    const dx = destBounds.center.x - srcBounds.center.x;
    const dy = destBounds.center.y - srcBounds.center.y;
    const plan = buildClonePlan(unit, attachments, dx, dy);
    const permCache = new Map<Permission, boolean>();
    const allowClone = await canCloneAndDelete(
      [plan.unit, ...plan.clonedAttachments],
      role,
      myId,
      permCache
    );

    if (allowClone) {
      try {
        await OBR.scene.items.deleteItems([unit.id]);
      } catch (err) {
        console.error("deleteItems failed, attempting move fallback:", err);
      }

      const remaining = await OBR.scene.items.getItems((i) => i.id === unit.id);
      if (remaining.length === 0) {
        arrivedOnPortal.set(plan.newUnitId, destPortal.id);
        try {
          await OBR.scene.items.addItems([
            plan.clonedUnit,
            ...plan.clonedAttachments,
          ]);
        } catch (err) {
          arrivedOnPortal.delete(plan.newUnitId);
          console.error("addItems failed during teleport:", err);
          return;
        }

        await applyReparentUpdates(plan.reparentUpdates, dx, dy);
        try {
          await OBR.player.select([plan.newUnitId]);
        } catch {
          // ignore selection errors
        }
        if (!isGm) {
          await consumePairCharge(sourcePortal.id, destPortal.id, 1);
        }
        await clearDestinationPeek();
        await peekCameraToDestination({
          ...ctx,
          unit: plan.clonedUnit,
          sourcePortal,
          sourceMeta,
          destPortal,
          destMeta,
          destCenter: destBounds.center,
        });
        return;
      }
    }

    // Fallback when player lacks DELETE/CREATE permission or deletion did not remove the token.
    const movedIds = await moveItemsAndVerify([unit], dx, dy, destPortal.id);
    if (movedIds.length === 0) return;

    if (!isGm) {
      await consumePairCharge(sourcePortal.id, destPortal.id, 1);
    }
    await clearDestinationPeek();
    await peekCameraToDestination({
      ...ctx,
      unit,
      sourcePortal,
      sourceMeta,
      destPortal,
      destMeta,
      destCenter: destBounds.center,
    });
  } finally {
    isTeleporting = false;
  }
}
