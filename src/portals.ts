import OBR, {
  buildLabel,
  buildLight,
  buildShape,
  isLight,
  isShape,
  Item,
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
  locked: boolean;
  autoTrigger?: boolean; // Trap mode: teleport immediately on step
  charges?: number | null; // null/undefined = infinite, >= 0 = remaining uses
  requiredKey?: string; // Optional keyword required in unit name/description
}

export interface PortalInfoContext {
  portal: Item;
  meta: PortalMetadata;
  partner: Item | null;
  partnerMeta: PortalMetadata | null;
  distanceCells: number | null;
  directionArrow: string;
  unitsOnPad: Item[];
}
export interface ActivePortalContext {
  unit: Item;
  sourcePortal: Item;
  sourceMeta: PortalMetadata;
  destPortal: Item;
  destMeta: PortalMetadata;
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

export function getPortalMeta(item: Item): PortalMetadata | null {
  const raw = item.metadata?.[PORTAL_META_KEY];
  if (raw && typeof raw === "object" && "sizeCells" in raw && "maxVisionCells" in raw) {
    return raw as PortalMetadata;
  }
  return null;
}

export async function getAllPortals(): Promise<Item[]> {
  return OBR.scene.items.getItems((item) => getPortalMeta(item) !== null);
}

export function unitHasKey(unit: Item, requiredKey?: string): boolean {
  const key = requiredKey?.trim().toLowerCase();
  if (!key) return true;
  const name = (unit.name || "").toLowerCase();
  const desc = (unit.description || "").toLowerCase();
  return name.includes(key) || desc.includes(key);
}

/**
 * Spawns a strictly 1-to-1 paired portal pad set (A <-> B) near the current viewport center.
 */
export async function spawnPortalPair(params: {
  baseName: string;
  sizeCells: number;
  maxVisionCells: number;
  autoTrigger: boolean;
  charges: number | null;
  requiredKey: string;
}): Promise<void> {
  const dpi = await OBR.scene.grid.getDpi();
  const existing = await getAllPortals();
  const color = PORTAL_COLORS[(existing.length / 2) % PORTAL_COLORS.length | 0];
  const pairNum = Math.floor(existing.length / 2) + 1;
  const labelBase = params.baseName.trim() || `Портал ${pairNum}`;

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

  const posA = await OBR.scene.grid.snapPosition(
    { x: centerWorld.x - offset / 2, y: centerWorld.y },
    1,
    false,
    true
  );
  const posB = await OBR.scene.grid.snapPosition(
    { x: centerWorld.x + offset / 2, y: centerWorld.y },
    1,
    false,
    true
  );

  const metaA: PortalMetadata = {
    label: `${labelBase} A`,
    partnerId: idB,
    sizeCells: params.sizeCells,
    maxVisionCells: params.maxVisionCells,
    color,
    locked: false,
    autoTrigger: params.autoTrigger,
    charges: params.charges,
    requiredKey: params.requiredKey.trim() || undefined,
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
    requiredKey: params.requiredKey.trim() || undefined,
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

/**
 * Strictly links two portals 1-to-1 (A <-> B), unlinking any previous partners first.
 */
export async function linkPortalsOneToOne(
  idA: string,
  idB: string
): Promise<void> {
  if (idA === idB) return;
  const portals = await getAllPortals();
  const toUpdate = new Set<string>([idA, idB]);

  for (const p of portals) {
    const meta = getPortalMeta(p);
    if (meta?.partnerId === idA || meta?.partnerId === idB) {
      toUpdate.add(p.id);
    }
  }

  await OBR.scene.items.updateItems(Array.from(toUpdate), (draft) => {
    for (const item of draft) {
      const meta = getPortalMeta(item);
      if (!meta) continue;
      if (item.id === idA) {
        meta.partnerId = idB;
      } else if (item.id === idB) {
        meta.partnerId = idA;
      } else if (meta.partnerId === idA || meta.partnerId === idB) {
        meta.partnerId = null;
      }
    }
  });
}

export async function togglePairLock(
  idA: string,
  idB: string | null,
  locked: boolean
): Promise<void> {
  const ids = idB ? [idA, idB] : [idA];
  await OBR.scene.items.updateItems(ids, (draft) => {
    for (const item of draft) {
      const meta = getPortalMeta(item);
      if (!meta) continue;
      meta.locked = locked;
      const baseName = meta.label.replace(/^(\[LOCKED\]|🔒)\s*/, "");
      item.name = locked ? `[LOCKED] ${baseName}` : baseName;
      if (isShape(item)) {
        item.style.strokeColor = locked ? "#ef4444" : meta.color;
        item.style.fillColor = locked ? "#ef4444" : meta.color;
        item.style.fillOpacity = locked ? 0.14 : 0.22;
      }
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
  const [selection, allItems, dpi] = await Promise.all([
    OBR.player.getSelection(),
    OBR.scene.items.getItems(),
    OBR.scene.grid.getDpi(),
  ]);
  if (!selection || selection.length !== 1) return null;

  const portal = allItems.find(
    (i) => i.id === selection[0] && getPortalMeta(i) !== null
  );
  if (!portal) return null;
  const meta = getPortalMeta(portal);
  if (!meta) return null;

  const partner = meta.partnerId
    ? allItems.find((i) => i.id === meta.partnerId) ?? null
    : null;
  const partnerMeta = partner ? getPortalMeta(partner) : null;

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

  return {
    portal,
    meta,
    partner,
    partnerMeta,
    distanceCells,
    directionArrow,
    unitsOnPad,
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

  const role = await OBR.player.getRole();
  const isLocked = info.meta.locked || info.partnerMeta.locked;
  if (isLocked && role !== "GM") return;

  isTeleporting = true;
  try {
    const [srcBounds, destBounds] = await Promise.all([
      OBR.scene.items.getItemBounds([info.portal.id]),
      OBR.scene.items.getItemBounds([info.partner.id]),
    ]);
    const dx = destBounds.center.x - srcBounds.center.x;
    const dy = destBounds.center.y - srcBounds.center.y;

    const toDelete: string[] = [];
    const toAdd: Item[] = [];
    const newIds: string[] = [];

    for (const unit of info.unitsOnPad) {
      const attachments = await OBR.scene.items.getItemAttachments([unit.id]);
      const realAttachments = attachments.filter(
        (att) => att.id !== unit.id && att.attachedTo === unit.id
      );
      const newUnitId = crypto.randomUUID();
      arrivalCooldowns.set(newUnitId, Date.now() + 3500);
      newIds.push(newUnitId);
      toDelete.push(unit.id);

      toAdd.push({
        ...unit,
        id: newUnitId,
        position: {
          x: unit.position.x + dx,
          y: unit.position.y + dy,
        },
      });

      for (const att of realAttachments) {
        toAdd.push({
          ...att,
          id: crypto.randomUUID(),
          attachedTo: newUnitId,
          position: {
            x: att.position.x + dx,
            y: att.position.y + dy,
          },
        });
      }
    }

    await OBR.scene.items.deleteItems(toDelete);
    await OBR.scene.items.addItems(toAdd);
    if (newIds.length > 0) {
      await OBR.player.select(newIds);
    }
    if (role !== "GM") {
      await consumePairCharge(info.portal.id, info.partner.id, 1);
    }

    await clearDestinationPeek();
    await focusCameraOnPortal(info.partner.id);
  } finally {
    isTeleporting = false;
  }
}

export async function deletePortalPair(
  idA: string,
  idB: string | null
): Promise<void> {
  const ids = idB ? [idA, idB] : [idA];
  await OBR.scene.items.deleteItems(ids);
}

/**
 * Finds if the player's active unit is standing inside any linked, unlocked portal.
 */
export async function detectActivePortalForPlayer(): Promise<ActivePortalContext | null> {
  const [role, myId, selection, allItems, dpi] = await Promise.all([
    OBR.player.getRole(),
    OBR.player.getId(),
    OBR.player.getSelection(),
    OBR.scene.items.getItems(),
    OBR.scene.grid.getDpi(),
  ]);

  const portals = allItems.filter((i) => getPortalMeta(i) !== null);
  if (portals.length === 0) return null;

  // Candidate units: selected CHARACTER/MOUNT first, otherwise player's owned CHARACTER tokens
  const charTokens = allItems.filter(
    (i) =>
      (i.layer === "CHARACTER" || i.layer === "MOUNT") &&
      getPortalMeta(i) === null
  );

  let candidateUnits: Item[] = [];
  if (selection && selection.length > 0) {
    candidateUnits = charTokens.filter((t) => selection.includes(t.id));
  }
  if (candidateUnits.length === 0 && role === "PLAYER") {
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
      if (!dest || !destMeta) continue;

      const pBounds = await OBR.scene.items.getItemBounds([portal.id]);
      const inside =
        uc.x >= pBounds.min.x &&
        uc.x <= pBounds.max.x &&
        uc.y >= pBounds.min.y &&
        uc.y <= pBounds.max.y;

      if (inside) {
        const attachments = await OBR.scene.items.getItemAttachments([unit.id]);
        const lights = attachments.filter(isLight);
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
        const remainingCharges = meta.charges;
        const hasCharges =
          remainingCharges === undefined ||
          remainingCharges === null ||
          remainingCharges > 0;

        return {
          unit,
          sourcePortal: portal,
          sourceMeta: meta,
          destPortal: dest,
          destMeta,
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
  if (ctx.sourceMeta.locked || ctx.destMeta.locked) return;

  const [dpi, destBounds] = await Promise.all([
    OBR.scene.grid.getDpi(),
    OBR.scene.items.getItemBounds([ctx.destPortal.id]),
  ]);

  const radiusPx = Math.max(dpi * 0.8, ctx.effectiveVisionCells * dpi);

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
    .plainText(`⬈ ${ctx.destMeta.label}`)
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

let isTeleporting = false;
const arrivalCooldowns = new Map<string, number>();

export function isOnArrivalCooldown(unitId: string): boolean {
  const until = arrivalCooldowns.get(unitId);
  if (!until) return false;
  if (Date.now() > until) {
    arrivalCooldowns.delete(unitId);
    return false;
  }
  return true;
}

async function consumePairCharge(
  idA: string,
  idB: string | null,
  amount = 1
): Promise<void> {
  const ids = idB ? [idA, idB] : [idA];
  let depleted = false;

  await OBR.scene.items.updateItems(ids, (draft) => {
    for (const item of draft) {
      const meta = getPortalMeta(item);
      if (!meta || meta.charges === undefined || meta.charges === null) continue;
      meta.charges = Math.max(0, meta.charges - amount);
      if (meta.charges === 0) {
        depleted = true;
      }
    }
  });

  if (depleted) {
    await togglePairLock(idA, idB, true);
  }
}

/**
 * Teleports the unit from sourcePortal to destPortal by spawning an exact clone
 * (plus all its attachments such as Dynamic Fog lights) at the destination and
 * removing the old instance so Dynamic Fog never computes a wall-colliding path.
 */
export async function teleportUnit(ctx: ActivePortalContext): Promise<void> {
  if (isTeleporting || ctx.sourceMeta.locked || ctx.destMeta.locked) return;
  if (!ctx.hasCharges || !ctx.hasRequiredKey) return;
  isTeleporting = true;

  try {
    const [srcBounds, destBounds, attachments] = await Promise.all([
      OBR.scene.items.getItemBounds([ctx.sourcePortal.id]),
      OBR.scene.items.getItemBounds([ctx.destPortal.id]),
      OBR.scene.items.getItemAttachments([ctx.unit.id]),
    ]);

    const dx = destBounds.center.x - srcBounds.center.x;
    const dy = destBounds.center.y - srcBounds.center.y;
    const newUnitId = crypto.randomUUID();

    // Cooldown prevents infinite ping-pong on auto-trigger trap portals
    arrivalCooldowns.set(newUnitId, Date.now() + 3500);

    const realAttachments = attachments.filter(
      (att) => att.id !== ctx.unit.id && att.attachedTo === ctx.unit.id
    );

    const clonedUnit: Item = {
      ...ctx.unit,
      id: newUnitId,
      position: {
        x: ctx.unit.position.x + dx,
        y: ctx.unit.position.y + dy,
      },
    };

    const clonedAttachments: Item[] = realAttachments.map((att) => ({
      ...att,
      id: crypto.randomUUID(),
      attachedTo: newUnitId,
      position: {
        x: att.position.x + dx,
        y: att.position.y + dy,
      },
    }));

    await OBR.scene.items.deleteItems([ctx.unit.id]);
    const remaining = await OBR.scene.items.getItems(
      (i) => i.id === ctx.unit.id
    );

    if (remaining.length > 0) {
      // Fallback if player lacks DELETE permission on GM-created token
      arrivalCooldowns.set(ctx.unit.id, Date.now() + 3500);
      await OBR.scene.items.updateItems([ctx.unit.id], (draft) => {
        for (const item of draft) {
          item.position = {
            x: item.position.x + dx,
            y: item.position.y + dy,
          };
        }
      });
      await consumePairCharge(ctx.sourcePortal.id, ctx.destPortal.id, 1);
      await clearDestinationPeek();
      await peekCameraToDestination(ctx);
      return;
    }

    await OBR.scene.items.addItems([clonedUnit, ...clonedAttachments]);
    await OBR.player.select([newUnitId]);
    await consumePairCharge(ctx.sourcePortal.id, ctx.destPortal.id, 1);

    await clearDestinationPeek();
    await peekCameraToDestination({
      ...ctx,
      unit: clonedUnit,
    });
  } finally {
    isTeleporting = false;
  }
}
