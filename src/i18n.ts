export type Lang = "ru" | "en";

const LANG_KEY = "owlbear-portals:lang";

export interface Translations {
  appTitle: string;
  sceneWarning: string;
  standingOnTitle: string;
  notOnPortal: string;
  portalLockedMsg: string;
  keyMissingMsg: (key: string) => string;
  noChargesMsg: string;
  chargesLabel: string;
  chargesInfinite: string;
  chargesRemaining: (left: number) => string;
  autoTriggerLabel: string;
  autoTriggerBadge: string;
  requiredKeyPlaceholder: string;
  requiredKeyBadge: (key: string) => string;
  teleportBtn: string;
  teleportAllBtn: (count: number) => string;
  peekBtn: string;
  returnBtn: string;
  visionInfo: (tokenCells: string, portalLimit: number, effective: string) => string;
  selectedPortalTitle: string;
  statusLabel: string;
  statusOpen: string;
  statusLocked: string;
  statusDepleted: string;
  partnerLabel: string;
  partnerMissing: string;
  locationLabel: (distCells: number, dir: string) => string;
  unitsOnPad: (count: number) => string;
  focusExitBtn: string;
  gmSectionTitle: string;
  createPairBtn: string;
  defaultPortalName: string;
  portalNamePlaceholder: string;
  padSizeLabel: string;
  visionLimitLabel: string;
  cellsUnit: string;
  pairsHeader: string;
  noPairs: string;
  pairLinkLabel: (a: string, b: string) => string;
  lockBtn: string;
  unlockBtn: string;
  rechargeBtn: string;
  deletePairBtn: string;
  contextTeleport: string;
  contextPortalInfo: string;
}

const RU: Translations = {
  appTitle: "Рунные Порталы",
  sceneWarning: "Откройте сцену в Owlbear Rodeo, чтобы использовать порталы.",
  standingOnTitle: "Активный портал",
  notOnPortal: "Поставьте своего юнита (или выделите портал) на карте, чтобы увидеть информацию и телепортироваться.",
  portalLockedMsg: "Портал заблокирован Мастером — игроки не могут войти.",
  keyMissingMsg: (key) => `Нужен ключ: «${key}» в имени или описании юнита.`,
  noChargesMsg: "Заряды портала исчерпаны.",
  chargesLabel: "Заряды (0 = ∞):",
  chargesInfinite: "∞",
  chargesRemaining: (left) => `Зарядов: ${left}`,
  autoTriggerLabel: "Авто-телепорт (ловушка)",
  autoTriggerBadge: "Авто",
  requiredKeyPlaceholder: "Ключ-слово (необяз.)",
  requiredKeyBadge: (key) => `Ключ: ${key}`,
  teleportBtn: "Войти в портал [E]",
  teleportAllBtn: (count) => `Переместить всех (${count})`,
  peekBtn: "Взглянуть на выход [V]",
  returnBtn: "Вернуться к юниту [R]",
  visionInfo: (tokenCells, portalLimit, effective) =>
    `Зрение юнита: ${tokenCells} | Лимит портала: ${portalLimit} кл. → Видно: ${effective} кл.`,
  selectedPortalTitle: "Информация о портале",
  statusLabel: "Статус:",
  statusOpen: "Открыт",
  statusLocked: "Заблокирован",
  statusDepleted: "Разряжен",
  partnerLabel: "Второй портал:",
  partnerMissing: "Не связан",
  locationLabel: (dist, dir) => `${dir} ${dist} кл.`,
  unitsOnPad: (count) => `Юнитов на плите: ${count}`,
  focusExitBtn: "Показать второй портал",
  gmSectionTitle: "Мастерская порталов (1-к-1)",
  createPairBtn: "Создать пару порталов (A ↔ B)",
  defaultPortalName: "Портал",
  portalNamePlaceholder: "Название (напр. Склеп)",
  padSizeLabel: "Размер плиты:",
  visionLimitLabel: "Лимит зрения:",
  cellsUnit: "кл.",
  pairsHeader: "Связанные пары (A ↔ B)",
  noPairs: "На сцене пока нет порталов.",
  pairLinkLabel: (a, b) => `${a} ↔ ${b}`,
  lockBtn: "Заблокировать",
  unlockBtn: "Разблокировать",
  rechargeBtn: "Зарядить",
  deletePairBtn: "Удалить",
  contextTeleport: "Войти в портал",
  contextPortalInfo: "Инфо о портале",
};

const EN: Translations = {
  appTitle: "Runic Portals",
  sceneWarning: "Open a scene in Owlbear Rodeo to use portals.",
  standingOnTitle: "Active Portal",
  notOnPortal: "Move your unit onto a portal pad (or click a portal) to inspect it and teleport.",
  portalLockedMsg: "This portal is locked by the GM — players cannot enter.",
  keyMissingMsg: (key) => `Requires key: "${key}" in unit name or description.`,
  noChargesMsg: "Portal charges are depleted.",
  chargesLabel: "Charges (0 = ∞):",
  chargesInfinite: "∞",
  chargesRemaining: (left) => `Charges: ${left}`,
  autoTriggerLabel: "Auto-teleport (trap)",
  autoTriggerBadge: "Auto",
  requiredKeyPlaceholder: "Key word (optional)",
  requiredKeyBadge: (key) => `Key: ${key}`,
  teleportBtn: "Enter Portal [E]",
  teleportAllBtn: (count) => `Teleport All (${count})`,
  peekBtn: "Peek Destination [V]",
  returnBtn: "Return to Unit [R]",
  visionInfo: (tokenCells, portalLimit, effective) =>
    `Unit vision: ${tokenCells} | Portal cap: ${portalLimit} cells → Visible: ${effective} cells`,
  selectedPortalTitle: "Portal Info",
  statusLabel: "Status:",
  statusOpen: "Open",
  statusLocked: "Locked",
  statusDepleted: "Depleted",
  partnerLabel: "Linked portal:",
  partnerMissing: "Unlinked",
  locationLabel: (dist, dir) => `${dir} ${dist} cells`,
  unitsOnPad: (count) => `Units on pad: ${count}`,
  focusExitBtn: "Locate Second Portal",
  gmSectionTitle: "Portal Forge (Strict 1-to-1)",
  createPairBtn: "Spawn Portal Pair (A ↔ B)",
  defaultPortalName: "Portal",
  portalNamePlaceholder: "Name (e.g. Crypt)",
  padSizeLabel: "Pad size:",
  visionLimitLabel: "Vision cap:",
  cellsUnit: "cells",
  pairsHeader: "Linked Pairs (A ↔ B)",
  noPairs: "No portals on this scene yet.",
  pairLinkLabel: (a, b) => `${a} ↔ ${b}`,
  lockBtn: "Lock",
  unlockBtn: "Unlock",
  rechargeBtn: "Recharge",
  deletePairBtn: "Delete",
  contextTeleport: "Enter Portal",
  contextPortalInfo: "Portal Info",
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
