# Runic Portals — Owlbear Rodeo Extension

[English](#english) | [Русский](#русский)

---

<a name="english"></a>
## English

An **Owlbear Rodeo 2.0** extension for strictly **1-to-1 paired teleporters** (`A ↔ B`, default 3×3 grid pads) with **Dynamic Fog destination vision preview**.

### Features
- **Strict 1-to-1 Portal Pairs (`A ↔ B`)**: every portal links to a single partner portal (`1×1`, `2×2`, `3×3`, or `4×4` cells, default `3×3`).
- **Dynamic Fog Destination Preview**: when a unit stands on Portal A, a local `LIGHT` is spawned at Portal B with radius `min(unit's Dynamic Fog vision, portal vision cap)` so the player sees the exit area before stepping through.
- **One-Key Teleport & Camera Peek**: press `E` / `T` to teleport, `V` to peek at the exit, `R` to return camera to your unit, or right-click your token → **Enter Portal**.
- **GM Controls**: spawn paired portals, seal/unseal pairs, or delete them.
- **Bilingual UI (EN / RU)**.

### Installation
- **GitHub Pages**: `https://Lumen-V.github.io/owlbear-portals/manifest.json`
- **Local dev server**: `npm install && npm run dev` → `http://localhost:5176/manifest.json`

---

<a name="русский"></a>
## Русский

Расширение для **Owlbear Rodeo 2.0** с парными телепортами **строго 1-к-1** (`A ↔ B`, по умолчанию плиты 3×3 клетки) и **предпросмотром зоны выхода через Dynamic Fog**.

### Возможности
- **Строгие пары 1-к-1 (`A ↔ B`)**: каждый портал связан только с одним напарником (размеры `1×1`, `2×2`, `3×3`, `4×4`, по умолчанию `3×3`).
- **Обзор выхода через Dynamic Fog**: когда юнит стоит на плите портала, у выходного портала локально создаётся источник зрения (`LIGHT`) с радиусом `min(зрение юнита в Dynamic Fog, лимит портала)` — игрок видит окрестности выхода до телепортации.
- **Телепорт одной клавишей**: нажмите `E` / `T` для входа в портал, `V` чтобы взглянуть камерой на выход, `R` чтобы вернуться к юниту, или ПКМ по токену → **«Войти в портал»**.
- **Управление Мастера**: создание пар, запечатывание/открытие и удаление.
- **Двуязычный интерфейс (RU / EN)**.

### Подключение
- **GitHub Pages**: `https://Lumen-V.github.io/owlbear-portals/manifest.json`
- **Локально**: `npm install && npm run dev` → `http://localhost:5176/manifest.json`
