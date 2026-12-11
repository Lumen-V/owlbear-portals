export type Lang = "ru" | "en";

const LANG_KEY = "owlbear-portals:lang";

export interface Translations {
  appTitle: string;
  sceneWarning: string;
  standingOnTitle: string;
  notOnPortal: string;
  portalLockedMsg: string;
  teleportBtn: string;
  peekBtn: string;
  returnBtn: string;
  visionInfo: (tokenCells: string, portalLimit: number, effective: string) => string;
  gmSectionTitle: string;
  createPairBtn: string;
  portalNamePlaceholder: string;
  padSizeLabel: string;
  visionLimitLabel: string;
  cellsUnit: string;
  pairsHeader: string;
  noPairs: string;
  pairLinkLabel: (a: string, b: string) => string;
  lockBtn: string;
  unlockBtn: string;
  deletePairBtn: string;
  bindExistingTitle: string;
  bindPortalA: string;
  bindPortalB: string;
  contextTeleport: string;
  contextPeek: string;
}

const RU: Translations = {
  appTitle: "Рунные Порталы",
  sceneWarning: "Откройте сцену в Owlbear Rodeo, чтобы использовать порталы.",
  standingOnTitle: "Активный портал",
  notOnPortal: "Поставьте своего юнита (или выделите его) на плиту портала, чтобы увидеть выход и телепортироваться.",
  portalLockedMsg: "Портал запечатан Мастером.",
  teleportBtn: "Войти в портал [E]",
  peekBtn: "Взглянуть на выход [V]",
  returnBtn: "Вернуться к юниту [R]",
  visionInfo: (tokenCells, portalLimit, effective) =>
    `Зрение юнита: ${tokenCells} | Лимит портала: ${portalLimit} кл. → Видно: ${effective} кл.`,
  gmSectionTitle: "Мастерская порталов (1-к-1)",
  createPairBtn: "Создать пару порталов (A ↔ B)",
  portalNamePlaceholder: "Название (напр. Склеп)",
  padSizeLabel: "Размер плиты:",
  visionLimitLabel: "Лимит зрения:",
  cellsUnit: "кл.",
  pairsHeader: "Связанные пары (A ↔ B)",
  noPairs: "На сцене пока нет порталов.",
  pairLinkLabel: (a, b) => `${a} ↔ ${b}`,
  lockBtn: "Закрыть",
  unlockBtn: "Открыть",
  deletePairBtn: "Удалить",
  bindExistingTitle: "Привязать к выделенному объекту:",
  bindPortalA: "Сделать порталом (или парой)",
  bindPortalB: "Связать с другим порталом 1-к-1",
  contextTeleport: "Войти в портал",
  contextPeek: "Посмотреть выход портала",
};

const EN: Translations = {
  appTitle: "Runic Portals",
  sceneWarning: "Open a scene in Owlbear Rodeo to use portals.",
  standingOnTitle: "Active Portal",
  notOnPortal: "Move (or select) your unit onto a portal pad to preview the destination and teleport.",
  portalLockedMsg: "This portal is sealed by the GM.",
  teleportBtn: "Enter Portal [E]",
  peekBtn: "Peek Destination [V]",
  returnBtn: "Return to Unit [R]",
  visionInfo: (tokenCells, portalLimit, effective) =>
    `Unit vision: ${tokenCells} | Portal cap: ${portalLimit} cells → Visible: ${effective} cells`,
  gmSectionTitle: "Portal Forge (Strict 1-to-1)",
  createPairBtn: "Spawn Portal Pair (A ↔ B)",
  portalNamePlaceholder: "Name (e.g. Crypt)",
  padSizeLabel: "Pad size:",
  visionLimitLabel: "Vision cap:",
  cellsUnit: "cells",
  pairsHeader: "Linked Pairs (A ↔ B)",
  noPairs: "No portals on this scene yet.",
  pairLinkLabel: (a, b) => `${a} ↔ ${b}`,
  lockBtn: "Seal",
  unlockBtn: "Unseal",
  deletePairBtn: "Delete",
  bindExistingTitle: "Turn selected map object into portal:",
  bindPortalA: "Mark as Portal",
  bindPortalB: "Link 1-to-1",
  contextTeleport: "Enter Portal",
  contextPeek: "Peek Portal Destination",
};

export const TRANSLATIONS: Record<Lang, Translations> = { ru: RU, en: EN };

export function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "ru" || saved === "en") return saved;
  } catch {
    // ignore
  }
  return navigator.language.toLowerCase().startsWith("ru") ? "ru" : "en";
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}
