# Runic Portals — Owlbear Rodeo Extension

[English](#english) | [Русский](#русский)

---

<a name="english"></a>
## English

An **Owlbear Rodeo 2.0** extension for strictly **1-to-1 paired teleporters** (`A ↔ B`) with **Dynamic Fog destination vision preview**, auto-trigger trap mode, charges, key locks, batch teleportation, and bilingual **EN / RU** UI.

### Features
- **Strict 1-to-1 Portal Pairs (`A ↔ B`)**: every portal links mutually to a single partner portal (`1×1`, `2×2`, `3×3`, or `4×4` cells, default `3×3`). Broken one-way links (for example from copy-pasting a single pad) are treated as unlinked; deleting one portal clears any dangling `partnerId` reference on the remaining pad.
- **Dynamic Fog Destination Preview**: when a unit stands on Portal A, a local `LIGHT` is spawned at Portal B with radius `min(unit's visible Dynamic Fog light radius, portal vision cap)` so players can scout the exit before teleporting. Vision cap is clamped to `1–50` cells; preview is not spawned if effective vision is `0` or when blocked for players (locked, depleted, or missing key).
- **Auto-Trigger Trap Mode**: optionally arm a portal pair to teleport units automatically the moment they enter a pad. Arrival suppression tracks the `(unitId, portalId)` pair and only re-arms after the unit leaves that arrival pad's bounds, preventing ping-pong loops.
- **Charges (`0 = ∞`)**: optionally limit a portal pair to `1–99` uses (`0` = infinite). Reaching `0` marks the pair as **Depleted** and blocks players until the GM clicks **Recharge**, which restores the pair's original charge count (or `1` on legacy pairs without `maxCharges`).
- **Required Key Locks**: optionally require a keyword (case-insensitive) in a unit's `name`, `description`, or image token label (`text.plainText`). Enforced per unit on both single teleport and **Teleport All**.
- **Portal Info Card & Auto-Open**: clicking/selecting a single portal pad opens the extension popover (only when the selection actually changes) and displays status (**Open** / **Locked** / **Depleted**), linked partner, badges, units on pad, distance & direction to the exit (hidden for players while locked), and quick actions.
- **Batch Teleport All**: move every eligible root unit on a pad in one action. Mounted riders attached to another unit on the same pad are excluded from the root list so they move with their mount without duplicating. On finite charges, non-GM transfers are capped to remaining charges.
- **Locate Second Portal & Camera Controls**: jump the camera straight to the linked exit (disabled for players when locked), peek the destination, or return to your unit.
- **Bilingual UI (EN / RU)**: switch language in the header; saved in `localStorage`.

### Controls & Keyboard Shortcuts
- **Context Menu**: right-click a token → **Enter Portal** (uses the right-clicked token when present), or right-click a portal pad → **Portal Info**.
- **Keyboard Shortcuts** (require the extension popover to be focused; ignored in text inputs and when `Ctrl`, `Meta`, or `Alt` is held):
  - `E` / `T` (RU layout: `У` / `Е`): Enter Portal (when enabled)
  - `V` (RU layout: `М`): Peek Destination (when enabled)
  - `R` (RU layout: `К`): Return to Unit

### GM Bypass Policy
- **GMs** bypass manual locks, depleted charges, key requirements, and hidden-portal (`visible: false`) filtering across **Enter Portal**, **Teleport All**, **Peek Destination**, and **Locate Second Portal**, and **do not consume charges** when teleporting.
- **Players** cannot see or use hidden portals, cannot peek/locate locked exits, are blocked by locks/depletion/missing keys, and consume `1` charge per teleported unit (for both single and batch **Teleport All**).

### Clone-vs-Move Behavior & Permissions
- **Clone-and-Delete (default)**: when permitted, teleportation deletes the original unit and spawns an exact clone plus its attachment tree (preserving nested parent/child links such as mounts, riders, and Dynamic Fog lights) at the destination so Dynamic Fog does not compute a wall-colliding drag path. Attachments with `disableAttachmentBehavior` containing `"DELETE"` are reparented and updated instead of cloned so they are not duplicated.
- **Move Fallback**: if the player lacks delete/create permissions (or deletion leaves the original item intact), the extension falls back to moving the original item in place and verifies that its position actually changed before consuming a charge or panning the camera.
- **Recommended Room Permissions for Players**:
  - `CHARACTER_DELETE` & `CHARACTER_CREATE` (and `MOUNT_DELETE` / `MOUNT_CREATE` for mounts) for clean clone-and-delete teleporting.
  - `ATTACHMENT_CREATE` & `ATTACHMENT_DELETE` (plus matching layer permissions if fog lights or notes are attached) so attached items clone cleanly.
  - `PROP_UPDATE` so player teleports can decrement charges on portal pads (charge update failures are caught safely and do not block peek cleanup or camera panning).

### Installation
- **GitHub Pages**: `https://Lumen-V.github.io/owlbear-portals/manifest.json`
- **Local dev server**: `npm install && npm run dev` → `http://localhost:5176/manifest.json`

---

<a name="русский"></a>
## Русский

Расширение для **Owlbear Rodeo 2.0** с парными телепортами **строго 1-к-1** (`A ↔ B`), **предпросмотром зоны выхода через Dynamic Fog**, авто-ловушками, зарядами, ключами, массовым переносом **«Переместить всех»** и двуязычным интерфейсом **RU / EN**.

### Возможности
- **Строгие пары 1-к-1 (`A ↔ B`)**: каждый портал взаимно связан только с одним напарником (размеры `1×1`, `2×2`, `3×3`, `4×4`, по умолчанию `3×3`). Односторонние ссылки (например, после копирования одной плиты) считаются несвязанными; при удалении портала ссылка `partnerId` на оставшейся плите очищается.
- **Обзор выхода через Dynamic Fog**: когда юнит стоит на плите портала, у выхода локально создаётся источник зрения (`LIGHT`) с радиусом `min(радиус видимого света юнита в Dynamic Fog, лимит портала)`. Лимит ограничивается диапазоном `1–50` клеток; если итоговое зрение `0` или портал недоступен игроку (заблокирован, разряжен или нет ключа), предпросмотр не создаётся.
- **Авто-телепорт (режим ловушки)**: опциональный автоматический перенос при входе на плиту. После прибытия пара `(unitId, portalId)` подавляется и снова активируется только после выхода юнита за границы плиты прибытия, что исключает бесконечный пинг-понг.
- **Заряды (`0 = ∞`)**: опциональный лимит `1–99` использований (`0` = бесконечно). При достижении `0` портал получает статус **Разряжен** и блокируется для игроков, пока Мастер не нажмёт **Зарядить** (восстанавливает исходное число зарядов, либо `1` для старых порталов без `maxCharges`).
- **Замки по ключу**: опциональное ключевое слово (без учёта регистра) в `name`, `description` или подписи токена (`text.plainText`). Проверяется для каждого юнита как при одиночном телепорте, так и в **«Переместить всех»**.
- **Карточка «Информация о портале» и авто-открытие**: выбор одной плиты портала открывает окно расширения (только при реальном изменении выделения) и показывает статус (**Открыт** / **Заблокирован** / **Разряжен**), напарника, значки, количество юнитов на плите, расстояние и направление к выходу (скрыто для игроков при блокировке) и быстрые действия.
- **Массовый перенос («Переместить всех»)**: переносит все подходящие корневые юниты на плите за одно действие. Всадники, прикреплённые к другому юниту на той же плите, исключаются из списка корней, чтобы они переносились вместе с ездовым существом без дублирования. При конечных зарядах перенос для игроков ограничивается остатком зарядов.
- **Поиск второго портала и камера**: переход камеры к выходу (отключено для игроков при блокировке), просмотр выхода и возврат к юниту.
- **Двуязычный интерфейс (RU / EN)**: переключатель языка в шапке сохраняется в `localStorage`.

### Управление и горячие клавиши
- **Контекстное меню**: ПКМ по токену → **«Войти в портал»** (использует именно тот токен, по которому нажали ПКМ), или ПКМ по плите → **«Инфо о портале»**.
- **Горячие клавиши** (работают, когда фокус находится в окне расширения; игнорируются в полях ввода и при зажатых `Ctrl`, `Meta`, `Alt`):
  - `E` / `T` (RU раскладка: `У` / `Е`): войти в портал (если кнопка активна)
  - `V` (RU раскладка: `М`): взглянуть на выход (если кнопка активна)
  - `R` (RU раскладка: `К`): вернуться к юниту

### Политика обхода для Мастера (GM)
- **Мастер (GM)** обходит ручную блокировку, нулевые заряды, требования ключа и скрытие порталов (`visible: false`) в действиях **«Войти в портал»**, **«Переместить всех»**, **«Взглянуть на выход»** и **«Показать второй портал»**, и **не тратит заряды** при телепортации.
- **Игроки** не видят и не используют скрытые порталы, не могут подсматривать/искать заблокированные выходы, блокируются замком/разрядом/отсутствием ключа и тратят по `1` заряду за каждого перенесённого юнита.

### Клонирование / перемещение и права комнаты
- **Клонирование с удалением (по умолчанию)**: если у пользователя достаточно прав, оригинал удаляется и в точке выхода создаётся точная копия вместе со всем деревом вложений (включая вложенные пары маунт/всадник и источники света Dynamic Fog), чтобы Dynamic Fog не строил путь сквозь стены. Вложения с `disableAttachmentBehavior`, содержащим `"DELETE"`, не клонируются, а перепривязываются и смещаются во избежание дублирования.
- **Запасное перемещение**: если не хватает прав на удаление/создание или оригинал не был удалён, расширение перемещает исходный токен и проверяет, что позиция реально изменилась, прежде чем списывать заряд или двигать камеру.
- **Рекомендуемые права комнаты для игроков**:
  - `CHARACTER_DELETE` и `CHARACTER_CREATE` (и `MOUNT_DELETE` / `MOUNT_CREATE` для ездовых токенов) для чистого клонирования.
  - `ATTACHMENT_CREATE` и `ATTACHMENT_DELETE` (плюс права на слой вложений, например Dynamic Fog, если они прикреплены) для переноса дерева вложений.
  - `PROP_UPDATE` для списания зарядов на плитах порталов (ошибки прав безопасно перехватываются и не прерывают очистку подсветки или перелёт камеры).

### Подключение
- **GitHub Pages**: `https://Lumen-V.github.io/owlbear-portals/manifest.json`
- **Локально**: `npm install && npm run dev` → `http://localhost:5176/manifest.json`
