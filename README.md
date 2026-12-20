<div align="center">

# EmberBlock New Era

**Лаунчер Minecraft Java Edition со встроенным ИИ-помощником, 3D-персонажем и живым небом**  
*A Minecraft Java Edition launcher with a built-in AI assistant, a 3D character and a live sky*

[Скачать / Download](https://github.com/Yuig/EmberBlockNewEra/releases/latest) · [Сайт / Website](https://emberblock.vercel.app) · [Telegram](https://t.me/EmberblockOfficial)

</div>

---

## 🇷🇺 Русский

### ✨ Что умеет лаунчер

- 🤖 **Ember AI** (сервис Vireonix). Читает логи и снимок папки игры, находит причину вылета и предлагает исправление. Любое действие выполняется **только после вашего согласия**.
- 🎙️ **Голос.** Голосовой ввод и озвучка ответов (экспериментально).
- 🧱 **Каталог Modrinth.** Моды, шейдеры, ресурспаки, датапаки и модпаки ставятся сразу в нужную сборку.
- 🧍 **3D-персонаж и скины.** Девять оригинальных скинов и ваши собственные.
- 🌅 **Живое небо и погода.** Небо на главной следует за вашим временем суток, а погоду (снег, дождь, гроза, туман) можно включить в настройках.
- 📚 **Библиотека сборок.** Закрепление, свои иконки, картинки миров, мастер первого запуска.
- 🔄 **Автообновление и откат.** Лаунчер сам находит новые версии на GitHub и умеет вернуться на предыдущую.
- 😴 **Режим сна.** Через 5 минут без действий на экране засыпает питомец, а анимации останавливаются, чтобы не нагружать процессор и видеокарту.
- 🗂️ Работа в системном трее, русский и английский языки.

### 📥 Установка

1. Откройте [последний релиз](https://github.com/Yuig/EmberBlockNewEra/releases/latest).
2. Скачайте `EmberBlock-New-Era-Setup-<версия>-x64.exe` и запустите.

Нужна Windows 10 или 11, 64-бит.

### 🔒 Приватность

Сообщения Ember AI уходят сервису Vireonix, число запросов в час ограничено. Не отправляйте в чат пароли и токены. Токены в логах, которые читает Ember, лаунчер скрывает сам.

### 🛠️ Сборка из исходников

Нужен Node.js 22 или новее.

```bash
npm install
npm start           # запустить лаунчер
npm test            # тесты
build-windows.bat   # установщик Windows, результат в папке release
```

Подробный вывод сборки сохраняется в `build-log.txt`.

| Папка | Что внутри |
|---|---|
| `src/` | Серверная часть лаунчера: запуск игры, загрузки, Ember AI |
| `ui/` | Интерфейс |
| `build/` | Иконки и тексты установщика |
| `test/` | Автотесты |

---

## 🇬🇧 English

### ✨ Features

- 🤖 **Ember AI** (powered by Vireonix). Reads logs and a snapshot of your game folder, finds the cause of a crash and suggests a fix. Every action runs **only after you approve it**.
- 🎙️ **Voice** input and spoken replies (experimental).
- 🧱 **Modrinth catalog.** Mods, shaders, resource packs, data packs and modpacks go straight into the build you choose.
- 🧍 **3D character and skins.** Nine original skins plus your own.
- 🌅 **Live sky and weather.** The home sky follows your local time of day, and weather (snow, rain, storm, fog) can be turned on in Settings.
- 📚 **Build library.** Pinning, custom icons, world pictures, first-run wizard.
- 🔄 **Auto-update and rollback.** The launcher finds new versions on GitHub and can go back to the previous one.
- 😴 **Sleep mode.** After 5 minutes of inactivity a sleeping pet appears and animations stop to reduce CPU and GPU load.
- 🗂️ System tray support, Russian and English interface.

### 📥 Install

1. Open the [latest release](https://github.com/Yuig/EmberBlockNewEra/releases/latest).
2. Download `EmberBlock-New-Era-Setup-<version>-x64.exe` and run it.

Requires Windows 10 or 11, 64-bit.

### 🔒 Privacy

Ember AI messages are sent to the Vireonix service and the hourly request count is limited. Do not send passwords or tokens in the chat. The launcher masks tokens in the logs Ember reads.

### 🛠️ Build from source

Requires Node.js 22 or newer.

```bash
npm install
npm start           # run the launcher
npm test            # run tests
build-windows.bat   # Windows installer, output in the release folder
```

The full build output is saved to `build-log.txt`.

---

<sub>EmberBlock is an independent project. It is not an official Mojang Studios or Microsoft product and is not affiliated with them. Minecraft is a trademark of Mojang Synergies AB.  
EmberBlock — независимый проект. Он не является официальным продуктом Mojang Studios или Microsoft и не связан с ними.</sub>
