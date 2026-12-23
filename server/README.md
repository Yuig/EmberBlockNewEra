# Вход через Telegram для EmberBlock

Необязательный вход в лаунчер. Без этого сервера лаунчер работает как раньше, кнопка входа показывает «скоро».

## Быстрый способ
Запустите `deploy.bat` (двойной клик). Скрипт спросит токен бота, сам создаст хранилище, опубликует сервер, подключит бота и впишет адрес в лаунчер. Нужны Node.js и бесплатный аккаунт Cloudflare (https://dash.cloudflare.com/sign-up). Токен берётся у @BotFather командой `/newbot`.

## Ручная настройка (если скрипт не подошёл)
1. В Telegram откройте @BotFather → `/newbot` → получите **токен** и **имя бота** (например `EmberBlockBot`).
2. Установите Wrangler и войдите: `npm i -g wrangler && wrangler login`.
3. Создайте хранилище: `wrangler kv namespace create AUTH` (скопируйте выданный `id`).
4. Создайте `wrangler.toml` рядом с `worker.js`:
   ```
   name = "emberblock-auth"
   main = "worker.js"
   compatibility_date = "2024-11-01"
   [vars]
   BOT_USERNAME = "EmberBlockBot"
   [[kv_namespaces]]
   binding = "AUTH"
   id = "<id из шага 3>"
   ```
5. Секреты: `wrangler secret put BOT_TOKEN` и `wrangler secret put WEBHOOK_SECRET` (любая длинная случайная строка).
6. `wrangler deploy` → получите адрес вида `https://emberblock-auth.<вы>.workers.dev`.
7. Подключите бота: откройте в браузере  
   `https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=<адрес>/tg/webhook&secret_token=<WEBHOOK_SECRET>`
8. В `src/backend.js` впишите адрес в `const AUTH_API = '...'` и выпустите лаунчер.

Код входа одноразовый и живёт 10 минут. Лаунчер хранит только Telegram-идентификатор, имя и токен в файле `account.json`.

## Если вход через браузер не работает
Создайте токен вручную: https://dash.cloudflare.com/profile/api-tokens → «Create Token» → шаблон **Edit Cloudflare Workers** → «Continue to summary» → «Create Token». Скопируйте токен, запустите `deploy.bat` и вставьте его в первый вопрос. Если аккаунтов Cloudflare несколько, перед запуском задайте переменную `CLOUDFLARE_ACCOUNT_ID`.

## Титул «Разработчик» и Telegram-ID
ID автора (8575477136 и 8228493894, это @LXEWUXY и @LXEWUXY_tvink) уже вписан в `worker.js` и `deploy.js`. Дополнительные ID можно добавить в `wrangler.toml` (`DEV_IDS`, через запятую; свой ID покажет бот по команде `/id`). Аккаунт с таким ID получает эксклюзивный титул «Разработчик» и дату «В лаунчере с 7 ноября 2026». Несколько ID перечисляются через запятую, значение хранится в `wrangler.toml` (`DEV_IDS`).

## Почему вход завершается сразу
Подтверждение входа хранится в Durable Object (привязка `PENDING`), а не в KV: KV на другом краю сети мог отдавать «пусто» до минуты. После обновления `worker.js` запустите `deploy.bat` ещё раз.

## Достижения на аккаунте
Сервер хранит достижения игрока в Durable Object `PROFILE` (по Telegram-ID) и отдаёт их через `POST /me/sync`. После обновления запустите `deploy.bat` ещё раз: он добавит привязку и миграцию `v2`. Старые токены входа перестают подходить, достаточно один раз войти заново.

Сервер хранит и выбранный титул игрока (поле `title` в `POST /me/sync`). Принимаются только существующие титулы, «Разработчик» только для ID из DEV_IDS.

## Бот: управление аккаунтом
Команды: `/profile`, `/title`, `/logout`, `/delete`, `/id` (они же кнопками под профилем). `deploy.bat` включает приём нажатий на кнопки (`callback_query`) и выставляет меню команд, поэтому после обновления его нужно запустить ещё раз. «Выйти везде» увеличивает номер поколения токенов игрока: все выданные ранее токены сразу перестают подходить.
