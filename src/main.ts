import "./style.css";
import OBR, { Theme } from "@owlbear-rodeo/sdk";
import { getInitialLang, Lang, saveLang, TRANSLATIONS } from "./i18n";
import {
  ActivePortalContext,
  clearDestinationPeek,
  deletePortalPair,
  detectActivePortalForPlayer,
  EXTENSION_ID,
  getAllPortals,
  getPortalMeta,
  peekCameraToDestination,
  returnCameraToUnit,
  showDestinationPeek,
  spawnPortalPair,
  teleportUnit,
  togglePairLock,
} from "./portals";

const appTitleEl = document.getElementById("app-title") as HTMLSpanElement;
const langBtn = document.getElementById("lang-btn") as HTMLButtonElement;
const sceneWarning = document.getElementById("scene-warning") as HTMLDivElement;
const standingTitle = document.getElementById("standing-title") as HTMLDivElement;
const notOnPortal = document.getElementById("not-on-portal") as HTMLDivElement;
const portalActiveBody = document.getElementById("portal-active-body") as HTMLDivElement;
const portalRoute = document.getElementById("portal-route") as HTMLDivElement;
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
const createPairBtn = document.getElementById("create-pair-btn") as HTMLButtonElement;
const pairsHeader = document.getElementById("pairs-header") as HTMLDivElement;
const pairsList = document.getElementById("pairs-list") as HTMLUListElement;

let currentLang: Lang = getInitialLang();
let sceneReady = false;
let isGm = false;
let activeCtx: ActivePortalContext | null = null;
let lastPeekKey = "";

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
  createPairBtn.textContent = tr.createPairBtn;
  pairsHeader.textContent = tr.pairsHeader;
  document.querySelectorAll<HTMLElement>("[data-unit]").forEach((el) => {
    el.textContent = tr.cellsUnit;
  });

  renderActiveContext();
  void refreshPairsList();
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
  portalSealedMsg.classList.toggle("hidden", !sealed);
  teleportBtn.disabled = sealed;
  peekBtn.disabled = sealed;
}

async function refreshActivePortal(): Promise<void> {
  if (!sceneReady) {
    activeCtx = null;
    renderActiveContext();
    return;
  }

  activeCtx = await detectActivePortalForPlayer();
  renderActiveContext();

  if (activeCtx) {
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
    nameSpan.textContent = partnerMeta
      ? tr.pairLinkLabel(meta.label, partnerMeta.label)
      : `${meta.label} (—)`;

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
          some: [{ key: "layer", value: "CHARACTER" }, { key: "layer", value: "MOUNT" }],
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
}

function setupDomEvents(): void {
  langBtn.addEventListener("click", () => {
    currentLang = currentLang === "ru" ? "en" : "ru";
    saveLang(currentLang);
    applyLanguage();
    if (OBR.isReady) void registerContextMenus();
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
    void spawnPortalPair({
      baseName: portalNameInput.value,
      sizeCells,
      maxVisionCells,
    }).then(() => {
      portalNameInput.value = "";
    });
  });

  // One-key teleport ('E' / 'T'), Peek ('V'), Return ('R') when panel is focused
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
      await refreshActivePortal();
      await refreshPairsList();
    };

    await onScene(await OBR.scene.isReady());
    OBR.scene.onReadyChange((ready) => {
      void onScene(ready);
    });

    OBR.scene.items.onChange(() => {
      void refreshActivePortal();
      void refreshPairsList();
    });

    OBR.player.onChange(() => {
      void refreshActivePortal();
    });
  });
}

void init();
