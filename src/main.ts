import "./style.css";
import OBR, { Theme } from "@owlbear-rodeo/sdk";
import { getInitialLang, Lang, saveLang, TRANSLATIONS } from "./i18n";
import {
  ActivePortalContext,
  clearArrivalSuppression,
  clearDestinationPeek,
  deletePortalPair,
  detectActivePortalForPlayer,
  EXTENSION_ID,
  focusCameraOnPortal,
  getAllPortals,
  getEffectiveCharges,
  getPortalMeta,
  inspectSelectedPortal,
  isSuppressedByArrival,
  peekCameraToDestination,
  PORTAL_META_KEY,
  PortalInfoContext,
  PortalMetadata,
  pruneArrivalSuppression,
  rechargePair,
  returnCameraToUnit,
  showDestinationPeek,
  spawnPortalPair,
  teleportAllUnitsOnPortal,
  teleportUnit,
  togglePairLock,
  unitHasKey,
} from "./portals";

const appTitleEl = document.getElementById("app-title") as HTMLSpanElement;
const langBtn = document.getElementById("lang-btn") as HTMLButtonElement;
const sceneWarning = document.getElementById("scene-warning") as HTMLDivElement;

const selectedPortalCard = document.getElementById("selected-portal-card") as HTMLElement;
const selectedPortalTitle = document.getElementById("selected-portal-title") as HTMLSpanElement;
const selectedPortalStatus = document.getElementById("selected-portal-status") as HTMLSpanElement;
const selectedPortalName = document.getElementById("selected-portal-name") as HTMLDivElement;
const selectedPortalBadges = document.getElementById("selected-portal-badges") as HTMLDivElement;
const selectedPartnerLabel = document.getElementById("selected-partner-label") as HTMLSpanElement;
const selectedPartnerValue = document.getElementById("selected-partner-value") as HTMLElement;
const selectedUnitsCount = document.getElementById("selected-units-count") as HTMLSpanElement;
const selectedLocationBadge = document.getElementById("selected-location-badge") as HTMLSpanElement;
const selectedSealedMsg = document.getElementById("selected-sealed-msg") as HTMLDivElement;
const teleportAllBtn = document.getElementById("teleport-all-btn") as HTMLButtonElement;
const infoRechargeBtn = document.getElementById("info-recharge-btn") as HTMLButtonElement;
const focusExitBtn = document.getElementById("focus-exit-btn") as HTMLButtonElement;
const infoLockBtn = document.getElementById("info-lock-btn") as HTMLButtonElement;

const standingTitle = document.getElementById("standing-title") as HTMLDivElement;
const notOnPortal = document.getElementById("not-on-portal") as HTMLDivElement;
const portalActiveBody = document.getElementById("portal-active-body") as HTMLDivElement;
const portalRoute = document.getElementById("portal-route") as HTMLDivElement;
const activePortalBadges = document.getElementById("active-portal-badges") as HTMLDivElement;
const visionInfo = document.getElementById("vision-info") as HTMLDivElement;
const portalSealedMsg = document.getElementById("portal-sealed-msg") as HTMLDivElement;
const teleportBtn = document.getElementById("teleport-btn") as HTMLButtonElement;
const peekBtn = document.getElementById("peek-btn") as HTMLButtonElement;
const returnBtn = document.getElementById("return-btn") as HTMLButtonElement;

const gmSection = document.getElementById("gm-section") as HTMLElement;
const gmTitle = document.getElementById("gm-title") as HTMLDivElement;
const portalNameInput = document.getElementById("portal-name-input") as HTMLInputElement;
const padSizeLabel = document.getElementById("pad-size-label") as HTMLSpanElement;
const padSizeSelect = document.getElementById("pad-size-select") as HTMLSelectElement;
const visionLimitLabel = document.getElementById("vision-limit-label") as HTMLSpanElement;
const visionLimitInput = document.getElementById("vision-limit-input") as HTMLInputElement;
const chargesLabel = document.getElementById("charges-label") as HTMLSpanElement;
const chargesInput = document.getElementById("charges-input") as HTMLInputElement;
const autoTriggerInput = document.getElementById("auto-trigger-input") as HTMLInputElement;
const autoTriggerLabel = document.getElementById("auto-trigger-label") as HTMLSpanElement;
const requiredKeyInput = document.getElementById("required-key-input") as HTMLInputElement;
const createPairBtn = document.getElementById("create-pair-btn") as HTMLButtonElement;
const pairsHeader = document.getElementById("pairs-header") as HTMLDivElement;
const pairsList = document.getElementById("pairs-list") as HTMLUListElement;

let currentLang: Lang = getInitialLang();
let sceneReady = false;
let isGm = false;
let activeCtx: ActivePortalContext | null = null;
let selectedInfo: PortalInfoContext | null = null;
let lastPeekKey = "";
let lastOpenedPortalId: string | null = null;
let lastOpenedAt = 0;
let lastSelectionKey = "";
let refreshSeq = 0;
let pairsSeq = 0;

function t() {
  return TRANSLATIONS[currentLang];
}

function selectionKey(ids?: string[]): string {
  if (!ids || ids.length === 0) return "";
  return [...ids].sort().join(",");
}

function applyTheme(theme: Theme): void {
  document.body.classList.toggle("light", theme.mode === "LIGHT");
  document.documentElement.style.setProperty("--primary", theme.primary.main);
}

function applyLanguage(): void {
  const tr = t();
  document.documentElement.lang = currentLang;
  appTitleEl.textContent = tr.appTitle;
  langBtn.textContent = currentLang === "ru" ? "EN" : "RU";
  sceneWarning.textContent = tr.sceneWarning;
  selectedPortalTitle.textContent = tr.selectedPortalTitle;
  selectedPartnerLabel.textContent = tr.partnerLabel;
  selectedSealedMsg.textContent = tr.portalLockedMsg;
  infoRechargeBtn.textContent = tr.rechargeBtn;
  focusExitBtn.textContent = tr.focusExitBtn;
  standingTitle.textContent = tr.standingOnTitle;
  notOnPortal.textContent = tr.notOnPortal;
  portalSealedMsg.textContent = tr.portalLockedMsg;
  teleportBtn.textContent = tr.teleportBtn;
  peekBtn.textContent = tr.peekBtn;
  returnBtn.textContent = tr.returnBtn;
  gmTitle.textContent = tr.gmSectionTitle;
  portalNameInput.placeholder = tr.portalNamePlaceholder;
  padSizeLabel.textContent = tr.padSizeLabel;
  visionLimitLabel.textContent = tr.visionLimitLabel;
  chargesLabel.textContent = tr.chargesLabel;
  autoTriggerLabel.textContent = tr.autoTriggerLabel;
  requiredKeyInput.placeholder = tr.requiredKeyPlaceholder;
  createPairBtn.textContent = tr.createPairBtn;
  pairsHeader.textContent = tr.pairsHeader;
  document.querySelectorAll<HTMLElement>("[data-unit]").forEach((el) => {
    el.textContent = tr.cellsUnit;
  });

  renderSelectedPortalInfo();
  renderActiveContext();
  void refreshPairsList();
}

function renderBadges(
  container: HTMLElement,
  meta: PortalMetadata,
  effectiveCharges: number | null
): void {
  const tr = t();
  container.innerHTML = "";
  if (meta.autoTrigger) {
    const b = document.createElement("span");
    b.className = "meta-badge auto";
    b.textContent = tr.autoTriggerBadge;
    container.appendChild(b);
  }
  if (effectiveCharges !== null) {
    const b = document.createElement("span");
    b.className = "meta-badge";
    b.textContent = tr.chargesRemaining(effectiveCharges);
    container.appendChild(b);
  }
  if (meta.requiredKey) {
    const b = document.createElement("span");
    b.className = "meta-badge key";
    b.textContent = tr.requiredKeyBadge(meta.requiredKey);
    container.appendChild(b);
  }
}

function renderSelectedPortalInfo(): void {
  const tr = t();
  if (!selectedInfo) {
    selectedPortalCard.classList.add("hidden");
    return;
  }

  selectedPortalCard.classList.remove("hidden");
  const isLocked =
    selectedInfo.meta.locked || Boolean(selectedInfo.partnerMeta?.locked);
  const effectiveCharges = getEffectiveCharges(
    selectedInfo.meta,
    selectedInfo.partnerMeta
  );
  const isDepleted = effectiveCharges === 0;
  const hideDest = !isGm && isLocked;

  selectedPortalName.textContent = selectedInfo.meta.label;
  renderBadges(selectedPortalBadges, selectedInfo.meta, effectiveCharges);

  if (isLocked) {
    selectedPortalStatus.textContent = tr.statusLocked;
    selectedPortalStatus.className = "status-pill locked";
  } else if (isDepleted) {
    selectedPortalStatus.textContent = tr.statusDepleted;
    selectedPortalStatus.className = "status-pill locked";
  } else {
    selectedPortalStatus.textContent = tr.statusOpen;
    selectedPortalStatus.className = "status-pill open";
  }

  selectedPartnerValue.textContent = selectedInfo.partnerMeta
    ? selectedInfo.partnerMeta.label
    : tr.partnerMissing;

  selectedUnitsCount.textContent = tr.unitsOnPad(selectedInfo.unitsOnPad.length);
  selectedLocationBadge.textContent =
    !hideDest && selectedInfo.distanceCells !== null
      ? tr.locationLabel(selectedInfo.distanceCells, selectedInfo.directionArrow)
      : "—";

  if (isLocked) {
    selectedSealedMsg.textContent = tr.portalLockedMsg;
    selectedSealedMsg.classList.remove("hidden");
  } else if (isDepleted) {
    selectedSealedMsg.textContent = tr.noChargesMsg;
    selectedSealedMsg.classList.remove("hidden");
  } else {
    selectedSealedMsg.classList.add("hidden");
  }

  const requiredKey =
    selectedInfo.meta.requiredKey || selectedInfo.partnerMeta?.requiredKey;
  const eligibleUnits = isGm
    ? selectedInfo.rootUnitsOnPad
    : selectedInfo.rootUnitsOnPad.filter((u) => unitHasKey(u, requiredKey));
  const transferableCount =
    !isGm && effectiveCharges !== null
      ? Math.min(eligibleUnits.length, effectiveCharges)
      : eligibleUnits.length;

  teleportAllBtn.textContent = tr.teleportAllBtn(transferableCount);
  teleportAllBtn.disabled =
    !selectedInfo.partner ||
    transferableCount === 0 ||
    (!isGm && (isLocked || isDepleted));

  focusExitBtn.disabled = !selectedInfo.partner || hideDest;

  infoLockBtn.classList.toggle("hidden", !isGm);
  infoLockBtn.textContent = isLocked ? tr.unlockBtn : tr.lockBtn;

  infoRechargeBtn.classList.toggle("hidden", !(isGm && isDepleted));
}

function renderActiveContext(): void {
  const tr = t();
  if (!activeCtx) {
    notOnPortal.classList.remove("hidden");
    portalActiveBody.classList.add("hidden");
    return;
  }

  notOnPortal.classList.add("hidden");
  portalActiveBody.classList.remove("hidden");

  const effectiveCharges = getEffectiveCharges(
    activeCtx.sourceMeta,
    activeCtx.destMeta
  );
  portalRoute.textContent = `${activeCtx.sourceMeta.label} → ${activeCtx.destMeta.label}`;
  renderBadges(activePortalBadges, activeCtx.sourceMeta, effectiveCharges);

  const tokenCellsStr =
    activeCtx.tokenVisionCells !== null
      ? `${activeCtx.tokenVisionCells} ${tr.cellsUnit}`
      : "—";
  visionInfo.textContent = tr.visionInfo(
    tokenCellsStr,
    activeCtx.sourceMeta.maxVisionCells,
    String(activeCtx.effectiveVisionCells)
  );

  const sealed = activeCtx.sourceMeta.locked || activeCtx.destMeta.locked;
  const requiredKey =
    activeCtx.sourceMeta.requiredKey || activeCtx.destMeta.requiredKey;
  if (sealed) {
    portalSealedMsg.textContent = tr.portalLockedMsg;
    portalSealedMsg.classList.remove("hidden");
  } else if (!activeCtx.hasCharges) {
    portalSealedMsg.textContent = tr.noChargesMsg;
    portalSealedMsg.classList.remove("hidden");
  } else if (!activeCtx.hasRequiredKey && requiredKey) {
    portalSealedMsg.textContent = tr.keyMissingMsg(requiredKey);
    portalSealedMsg.classList.remove("hidden");
  } else {
    portalSealedMsg.classList.add("hidden");
  }

  const blocked =
    !isGm && (sealed || !activeCtx.hasCharges || !activeCtx.hasRequiredKey);
  teleportBtn.disabled = blocked;
  peekBtn.disabled = blocked;
}

async function refreshAll(fromSelectionChange = false): Promise<void> {
  const seq = ++refreshSeq;
  if (!sceneReady) {
    activeCtx = null;
    selectedInfo = null;
    lastPeekKey = "";
    lastOpenedPortalId = null;
    clearArrivalSuppression();
    renderSelectedPortalInfo();
    renderActiveContext();
    pairsList.replaceChildren();
    return;
  }

  await pruneArrivalSuppression();
  if (seq !== refreshSeq) return;

  const nextSelectedInfo = await inspectSelectedPortal();
  if (seq !== refreshSeq) return;
  selectedInfo = nextSelectedInfo;
  renderSelectedPortalInfo();

  if (fromSelectionChange && selectedInfo) {
    const now = Date.now();
    if (
      lastOpenedPortalId !== selectedInfo.portal.id ||
      now - lastOpenedAt > 2500
    ) {
      lastOpenedPortalId = selectedInfo.portal.id;
      lastOpenedAt = now;
      void OBR.action.open();
    }
  } else if (!selectedInfo) {
    lastOpenedPortalId = null;
  }

  const nextActiveCtx = await detectActivePortalForPlayer();
  if (seq !== refreshSeq) return;
  activeCtx = nextActiveCtx;
  renderActiveContext();

  if (isGm) {
    void refreshPairsList();
  }

  if (activeCtx) {
    const canAutoFire =
      Boolean(activeCtx.sourceMeta.autoTrigger) &&
      !activeCtx.sourceMeta.locked &&
      !activeCtx.destMeta.locked &&
      activeCtx.hasCharges &&
      activeCtx.hasRequiredKey &&
      !isSuppressedByArrival(activeCtx.unit.id, activeCtx.sourcePortal.id);

    if (canAutoFire) {
      lastPeekKey = "";
      await teleportUnit(activeCtx);
      return;
    }

    const peekKey = [
      activeCtx.unit.id,
      activeCtx.sourcePortal.id,
      activeCtx.destPortal.id,
      activeCtx.effectiveVisionCells,
      activeCtx.sourceMeta.locked,
      activeCtx.destMeta.locked,
      activeCtx.hasRequiredKey,
      activeCtx.hasCharges,
      isGm,
      Math.round(activeCtx.destCenter.x),
      Math.round(activeCtx.destCenter.y),
      activeCtx.destMeta.label,
      activeCtx.destMeta.color,
    ].join("|");

    if (peekKey !== lastPeekKey) {
      lastPeekKey = peekKey;
      await showDestinationPeek(activeCtx);
    }
  } else if (lastPeekKey) {
    lastPeekKey = "";
    await clearDestinationPeek();
  }
}

async function refreshPairsList(): Promise<void> {
  const seq = ++pairsSeq;
  if (!sceneReady || !isGm) {
    pairsList.replaceChildren();
    return;
  }

  const tr = t();
  const portals = await getAllPortals(true);
  if (seq !== pairsSeq) return;

  const frag = document.createDocumentFragment();
  const seen = new Set<string>();
  let count = 0;

  for (const p of portals) {
    if (seen.has(p.id)) continue;
    const meta = getPortalMeta(p);
    if (!meta) continue;
    seen.add(p.id);

    const rawPartner = meta.partnerId
      ? portals.find((x) => x.id === meta.partnerId)
      : undefined;
    const rawPartnerMeta = rawPartner ? getPortalMeta(rawPartner) : null;
    const partner =
      rawPartner && rawPartnerMeta && rawPartnerMeta.partnerId === p.id
        ? rawPartner
        : undefined;
    const partnerMeta = partner ? rawPartnerMeta : null;
    if (partner) seen.add(partner.id);

    const isLocked = meta.locked || Boolean(partnerMeta?.locked);
    const effectiveCharges = getEffectiveCharges(meta, partnerMeta);
    const isDepleted = effectiveCharges === 0;

    count++;
    const li = document.createElement("li");
    li.className = "pair-item";

    const nameSpan = document.createElement("span");
    nameSpan.className = "pair-name";
    const statusPrefix = isLocked
      ? `[${tr.statusLocked}] `
      : isDepleted
      ? `[${tr.statusDepleted}] `
      : meta.autoTrigger
      ? `[${tr.autoTriggerBadge}] `
      : "";
    const chargeTag =
      effectiveCharges !== null ? ` [${effectiveCharges}]` : "";
    nameSpan.textContent =
      statusPrefix +
      (partnerMeta
        ? tr.pairLinkLabel(meta.label, partnerMeta.label)
        : `${meta.label} (—)`) +
      chargeTag;

    const btns = document.createElement("div");
    btns.className = "pair-btns";

    if (isDepleted) {
      const rechargeBtn = document.createElement("button");
      rechargeBtn.type = "button";
      rechargeBtn.className = "mini-btn";
      rechargeBtn.textContent = tr.rechargeBtn;
      rechargeBtn.addEventListener("click", () => {
        void rechargePair(p.id, partner?.id ?? null).catch((err) => {
          console.error("Failed to recharge portal pair:", err);
        });
      });
      btns.appendChild(rechargeBtn);
    }

    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.className = "mini-btn";
    lockBtn.textContent = isLocked ? tr.unlockBtn : tr.lockBtn;
    lockBtn.addEventListener("click", () => {
      void togglePairLock(p.id, partner?.id ?? null, !isLocked).catch((err) => {
        console.error("Failed to toggle portal lock:", err);
      });
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-btn danger";
    delBtn.textContent = tr.deletePairBtn;
    delBtn.addEventListener("click", () => {
      void deletePortalPair(p.id, partner?.id ?? null).catch((err) => {
        console.error("Failed to delete portal pair:", err);
      });
    });

    btns.append(lockBtn, delBtn);
    li.append(nameSpan, btns);
    frag.appendChild(li);
  }

  if (count === 0) {
    const li = document.createElement("li");
    li.className = "muted-msg";
    li.textContent = tr.noPairs;
    frag.appendChild(li);
  }

  pairsList.replaceChildren(frag);
}

async function registerContextMenus(): Promise<void> {
  const iconUrl = new URL("icon.svg", window.location.href).href;
  await OBR.contextMenu.create({
    id: `${EXTENSION_ID}/teleport`,
    icons: [
      {
        icon: iconUrl,
        label: t().contextTeleport,
        filter: {
          min: 1,
          max: 1,
          some: [
            { key: "layer", value: "CHARACTER" },
            { key: "layer", value: "MOUNT" },
          ],
        },
      },
    ],
    async onClick(context) {
      const preferredId = context.items[0]?.id;
      const ctx = await detectActivePortalForPlayer(preferredId);
      if (ctx) {
        await teleportUnit(ctx);
      } else {
        await OBR.action.open();
      }
    },
  });

  await OBR.contextMenu.create({
    id: `${EXTENSION_ID}/portal-info`,
    icons: [
      {
        icon: iconUrl,
        label: t().contextPortalInfo,
        filter: {
          min: 1,
          max: 1,
          every: [
            {
              key: ["metadata", PORTAL_META_KEY],
              operator: "!=",
              value: undefined,
            },
          ],
        },
      },
    ],
    async onClick() {
      await OBR.action.open();
      await refreshAll(false);
    },
  });
}

function setupDomEvents(): void {
  langBtn.addEventListener("click", () => {
    currentLang = currentLang === "ru" ? "en" : "ru";
    saveLang(currentLang);
    applyLanguage();
    if (OBR.isReady) void registerContextMenus();
  });

  teleportAllBtn.addEventListener("click", () => {
    if (selectedInfo) void teleportAllUnitsOnPortal(selectedInfo);
  });

  infoRechargeBtn.addEventListener("click", () => {
    if (!selectedInfo) return;
    void rechargePair(
      selectedInfo.portal.id,
      selectedInfo.partner?.id ?? null
    ).catch((err) => {
      console.error("Failed to recharge portal pair:", err);
    });
  });

  focusExitBtn.addEventListener("click", () => {
    if (!selectedInfo?.partner) return;
    const isLocked =
      selectedInfo.meta.locked || Boolean(selectedInfo.partnerMeta?.locked);
    if (!isGm && isLocked) return;
    void focusCameraOnPortal(selectedInfo.partner.id);
  });

  infoLockBtn.addEventListener("click", () => {
    if (!selectedInfo) return;
    const isLocked =
      selectedInfo.meta.locked || Boolean(selectedInfo.partnerMeta?.locked);
    void togglePairLock(
      selectedInfo.portal.id,
      selectedInfo.partner?.id ?? null,
      !isLocked
    ).catch((err) => {
      console.error("Failed to toggle portal lock:", err);
    });
  });

  teleportBtn.addEventListener("click", () => {
    if (activeCtx) void teleportUnit(activeCtx);
  });

  peekBtn.addEventListener("click", () => {
    if (activeCtx && !peekBtn.disabled) void peekCameraToDestination(activeCtx);
  });

  returnBtn.addEventListener("click", () => {
    if (activeCtx) void returnCameraToUnit(activeCtx.unit.id);
  });

  createPairBtn.addEventListener("click", () => {
    const sizeCells = Number(padSizeSelect.value) || 3;
    const rawVision =
      visionLimitInput.value.trim() === "" ? 6 : Number(visionLimitInput.value);
    const maxVisionCells = Math.min(
      50,
      Math.max(1, Math.floor(Number.isFinite(rawVision) ? rawVision : 6))
    );
    const rawCharges =
      chargesInput.value.trim() === "" ? 0 : Number(chargesInput.value);
    const clampedCharges = Math.min(
      99,
      Math.max(0, Math.floor(Number.isFinite(rawCharges) ? rawCharges : 0))
    );
    const charges = clampedCharges > 0 ? clampedCharges : null;

    visionLimitInput.value = String(maxVisionCells);
    chargesInput.value = String(clampedCharges);

    void spawnPortalPair({
      baseName: portalNameInput.value,
      defaultName: t().defaultPortalName,
      sizeCells,
      maxVisionCells,
      autoTrigger: autoTriggerInput.checked,
      charges,
      requiredKey: requiredKeyInput.value,
    })
      .then(() => {
        portalNameInput.value = "";
        requiredKeyInput.value = "";
        chargesInput.value = "0";
        autoTriggerInput.checked = false;
      })
      .catch((err) => {
        console.error("Failed to spawn portal pair:", err);
      });
  });

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!activeCtx) return;

    const k = e.key.toLowerCase();
    if (k === "e" || k === "t" || k === "у" || k === "е") {
      if (teleportBtn.disabled) return;
      e.preventDefault();
      void teleportUnit(activeCtx);
    } else if (k === "v" || k === "м") {
      if (peekBtn.disabled) return;
      e.preventDefault();
      void peekCameraToDestination(activeCtx);
    } else if (k === "r" || k === "к") {
      e.preventDefault();
      void returnCameraToUnit(activeCtx.unit.id);
    }
  });
}

async function init(): Promise<void> {
  setupDomEvents();
  applyLanguage();

  OBR.onReady(async () => {
    applyTheme(await OBR.theme.getTheme());
    OBR.theme.onChange(applyTheme);

    const [role, initialSelection] = await Promise.all([
      OBR.player.getRole(),
      OBR.player.getSelection(),
    ]);
    isGm = role === "GM";
    lastSelectionKey = selectionKey(initialSelection);
    gmSection.classList.toggle("hidden", !isGm);

    await registerContextMenus();

    const onScene = async (ready: boolean) => {
      sceneReady = ready;
      sceneWarning.classList.toggle("hidden", ready);
      await refreshAll(false);
    };

    await onScene(await OBR.scene.isReady());
    OBR.scene.onReadyChange((ready) => {
      void onScene(ready);
    });

    OBR.scene.items.onChange(() => {
      void refreshAll(false);
    });

    OBR.player.onChange((player) => {
      const nextIsGm = player.role === "GM";
      const roleChanged = nextIsGm !== isGm;
      if (roleChanged) {
        isGm = nextIsGm;
        gmSection.classList.toggle("hidden", !isGm);
      }

      const nextSelectionKey = selectionKey(player.selection);
      const selectionChanged = nextSelectionKey !== lastSelectionKey;
      lastSelectionKey = nextSelectionKey;

      if (selectionChanged || roleChanged) {
        void refreshAll(selectionChanged);
      }
    });
  });
}

void init();
