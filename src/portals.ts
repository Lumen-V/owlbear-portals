import OBR, {
  buildLabel,
  buildLight,
  buildShape,
  isLight,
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
}

export interface ActivePortalContext {
  unit: Item;
  sourcePortal: Item;
  sourceMeta: PortalMetadata;
  destPortal: Item;
  destMeta: PortalMetadata;
  tokenVisionCells: number | null;
  effectiveVisionCells: number;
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

/**
 * Spawns a strictly 1-to-1 paired portal pad set (A <-> B) near the current viewport center.
 */
export async function spawnPortalPair(params: {
  baseName: string;
  sizeCells: number;
  maxVisionCells: number;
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
  };
  const metaB: PortalMetadata = {
    label: `${labelBase} B`,
    partnerId: idA,
    sizeCells: params.sizeCells,
    maxVisionCells: params.maxVisionCells,
    color,
    locked: false,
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
      if (meta) meta.locked = locked;
    }
  });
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

        return {
          unit,
          sourcePortal: portal,
          sourceMeta: meta,
          destPortal: dest,
          destMeta,
          tokenVisionCells,
          effectiveVisionCells,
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

/**
 * Teleports the unit from sourcePortal to destPortal by spawning an exact clone
 * (plus all its attachments such as Dynamic Fog lights) at the destination and
 * removing the old instance so Dynamic Fog never computes a wall-colliding path.
 */
export async function teleportUnit(ctx: ActivePortalContext): Promise<void> {
  if (isTeleporting || ctx.sourceMeta.locked || ctx.destMeta.locked) return;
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
      await OBR.scene.items.updateItems([ctx.unit.id], (draft) => {
        for (const item of draft) {
          item.position = {
            x: item.position.x + dx,
            y: item.position.y + dy,
          };
        }
      });
      await clearDestinationPeek();
      await peekCameraToDestination(ctx);
      return;
    }

    await OBR.scene.items.addItems([clonedUnit, ...clonedAttachments]);
    await OBR.player.select([newUnitId]);

    await clearDestinationPeek();
    await peekCameraToDestination({
      ...ctx,
      unit: clonedUnit,
    });
  } finally {
    isTeleporting = false;
  }
}
