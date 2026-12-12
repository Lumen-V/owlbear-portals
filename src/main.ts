import "./style.css";
import OBR, { Theme } from "@owlbear-rodeo/sdk";
import { getInitialLang, Lang, saveLang, TRANSLATIONS } from "./i18n";
import {
  ActivePortalContext,
  clearDestinationPeek,
  deletePortalPair,
  detectActivePortalForPlayer,
  EXTENSION_ID,
  focusCameraOnPortal,
  getAllPortals,
  getPortalMeta,
  inspectSelectedPortal,
  isOnArrivalCooldown,
  peekCameraToDestination,
  PORTAL_META_KEY,
  PortalInfoContext,
  PortalMetadata,
  returnCameraToUnit,
  showDestinationPeek,
  spawnPortalPair,
  teleportAllUnitsOnPortal,
  teleportUnit,
  togglePairLock,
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

function t() {
  return TRANSLATIONS[currentLang];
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

function renderBadges(container: HTMLElement, meta: PortalMetadata): void {
  const tr = t();
  container.innerHTML = "";
  if (meta.autoTrigger) {
    const b = document.createElement("span");
    b.className = "meta-badge auto";
    b.textContent = tr.autoTriggerBadge;
    container.appendChild(b);
  }
  if (meta.charges !== undefined && meta.charges !== null) {
    const b = document.createElement("span");
    b.className = "meta-badge";
    b.textContent = tr.chargesRemaining(meta.charges);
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

  selectedPortalName.textContent = selectedInfo.meta.label;
  renderBadges(selectedPortalBadges, selectedInfo.meta);
  selectedPortalStatus.textContent = isLocked ? tr.statusLocked : tr.statusOpen;
  selectedPortalStatus.className = `status-pill ${isLocked ? "locked" : "open"}`;

  selectedPartnerValue.textContent = selectedInfo.partnerMeta
    ? selectedInfo.partnerMeta.label
    : tr.partnerMissing;

  selectedUnitsCount.textContent = tr.unitsOnPad(selectedInfo.unitsOnPad.length);
  selectedLocationBadge.textContent =
    selectedInfo.distanceCells !== null
      ? tr.locationLabel(selectedInfo.distanceCells, selectedInfo.directionArrow)
      : "—";

  selectedSealedMsg.classList.toggle("hidden", !isLocked);

  teleportAllBtn.textContent = tr.teleportAllBtn(selectedInfo.unitsOnPad.length);
  teleportAllBtn.disabled =
    !selectedInfo.partner ||
    selectedInfo.unitsOnPad.length === 0 ||
    (isLocked && !isGm);

  focusExitBtn.disabled = !selectedInfo.partner;

  infoLockBtn.classList.toggle("hidden", !isGm);
  infoLockBtn.textContent = selectedInfo.meta.locked ? tr.unlockBtn : tr.lockBtn;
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

  portalRoute.textContent = `${activeCtx.sourceMeta.label} → ${activeCtx.destMeta.label}`;
  renderBadges(activePortalBadges, activeCtx.sourceMeta);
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
  const requiredKey = activeCtx.sourceMeta.requiredKey || activeCtx.destMeta.requiredKey;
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

  const blocked = sealed || !activeCtx.hasCharges || !activeCtx.hasRequiredKey;
  teleportBtn.disabled = blocked;
  peekBtn.disabled = sealed;
}

async function refreshAll(fromSelectionChange = false): Promise<void> {
  if (!sceneReady) {
    activeCtx = null;
    selectedInfo = null;
    renderSelectedPortalInfo();
    renderActiveContext();
    return;
  }

  selectedInfo = await inspectSelectedPortal();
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

  activeCtx = await detectActivePortalForPlayer();
  renderActiveContext();

  if (activeCtx) {
    const canAutoFire =
      Boolean(activeCtx.sourceMeta.autoTrigger) &&
      !activeCtx.sourceMeta.locked &&
      !activeCtx.destMeta.locked &&
      activeCtx.hasCharges &&
      activeCtx.hasRequiredKey &&
      !isOnArrivalCooldown(activeCtx.unit.id);

    if (canAutoFire) {
      lastPeekKey = "";
      await teleportUnit(activeCtx);
      return;
    }

    const key = `${activeCtx.unit.id}:${activeCtx.sourcePortal.id}:${activeCtx.effectiveVisionCells}:${activeCtx.sourceMeta.locked}`;
    if (key !== lastPeekKey) {
      lastPeekKey = key;
      await showDestinationPeek(activeCtx);
    }
  } else if (lastPeekKey) {
    lastPeekKey = "";
    await clearDestinationPeek();
  }
}

async function refreshPairsList(): Promise<void> {
  if (!sceneReady || !isGm) {
    pairsList.innerHTML = "";
    return;
  }

  const tr = t();
  const portals = await getAllPortals();
  pairsList.innerHTML = "";

  const seen = new Set<string>();
  let count = 0;

  for (const p of portals) {
    if (seen.has(p.id)) continue;
    const meta = getPortalMeta(p);
    if (!meta) continue;
    seen.add(p.id);

    const partner = meta.partnerId
      ? portals.find((x) => x.id === meta.partnerId)
      : undefined;
    const partnerMeta = partner ? getPortalMeta(partner) : null;
    if (partner) seen.add(partner.id);

    count++;
    const li = document.createElement("li");
    li.className = "pair-item";

    const nameSpan = document.createElement("span");
    nameSpan.className = "pair-name";
    const lockPrefix = meta.locked
      ? `[${tr.statusLocked}] `
      : meta.autoTrigger
      ? `[${tr.autoTriggerBadge}] `
      : "";
    const chargeTag =
      meta.charges !== undefined && meta.charges !== null
        ? ` [${meta.charges}]`
        : "";
    nameSpan.textContent =
      lockPrefix +
      (partnerMeta
        ? tr.pairLinkLabel(meta.label, partnerMeta.label)
        : `${meta.label} (—)`) +
      chargeTag;

    const btns = document.createElement("div");
    btns.className = "pair-btns";

    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.className = "mini-btn";
    lockBtn.textContent = meta.locked ? tr.unlockBtn : tr.lockBtn;
    lockBtn.addEventListener("click", () => {
      void togglePairLock(p.id, partner?.id ?? null, !meta.locked);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-btn danger";
    delBtn.textContent = tr.deletePairBtn;
    delBtn.addEventListener("click", () => {
      void deletePortalPair(p.id, partner?.id ?? null);
    });

    btns.append(lockBtn, delBtn);
    li.append(nameSpan, btns);
    pairsList.appendChild(li);
  }

  if (count === 0) {
    const li = document.createElement("li");
    li.className = "muted-msg";
    li.textContent = tr.noPairs;
    pairsList.appendChild(li);
  }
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
    async onClick() {
      const ctx = await detectActivePortalForPlayer();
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
          every: [{ key: ["metadata", PORTAL_META_KEY], operator: "!=", value: undefined }],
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

  focusExitBtn.addEventListener("click", () => {
    if (selectedInfo?.partner) void focusCameraOnPortal(selectedInfo.partner.id);
  });

  infoLockBtn.addEventListener("click", () => {
    if (!selectedInfo) return;
    void togglePairLock(
      selectedInfo.portal.id,
      selectedInfo.partner?.id ?? null,
      !selectedInfo.meta.locked
    );
  });

  teleportBtn.addEventListener("click", () => {
    if (activeCtx) void teleportUnit(activeCtx);
  });

  peekBtn.addEventListener("click", () => {
    if (activeCtx) void peekCameraToDestination(activeCtx);
  });

  returnBtn.addEventListener("click", () => {
    if (activeCtx) void returnCameraToUnit(activeCtx.unit.id);
  });

  createPairBtn.addEventListener("click", () => {
    const sizeCells = Number(padSizeSelect.value) || 3;
    const maxVisionCells = Math.max(1, Number(visionLimitInput.value) || 6);
    const rawCharges = Math.max(0, Number(chargesInput.value) || 0);
    const charges = rawCharges > 0 ? rawCharges : null;
    void spawnPortalPair({
      baseName: portalNameInput.value,
      sizeCells,
      maxVisionCells,
      autoTrigger: autoTriggerInput.checked,
      charges,
      requiredKey: requiredKeyInput.value,
    }).then(() => {
      portalNameInput.value = "";
      requiredKeyInput.value = "";
      chargesInput.value = "0";
      autoTriggerInput.checked = false;
    });
  });

  window.addEventListener("keydown", (e) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!activeCtx) return;

    const k = e.key.toLowerCase();
    if (k === "e" || k === "t" || k === "у" || k === "е") {
      e.preventDefault();
      void teleportUnit(activeCtx);
    } else if (k === "v" || k === "м") {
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

    const role = await OBR.player.getRole();
    isGm = role === "GM";
    gmSection.classList.toggle("hidden", !isGm);

    await registerContextMenus();

    const onScene = async (ready: boolean) => {
      sceneReady = ready;
      sceneWarning.classList.toggle("hidden", ready);
      await refreshAll(false);
      await refreshPairsList();
    };

    await onScene(await OBR.scene.isReady());
    OBR.scene.onReadyChange((ready) => {
      void onScene(ready);
    });

    OBR.scene.items.onChange(() => {
      void refreshAll(false);
      void refreshPairsList();
    });

    OBR.player.onChange(() => {
      void refreshAll(true);
    });
  });
}

void init();
