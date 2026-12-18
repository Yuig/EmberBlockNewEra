EmberBlock New Era 0.2.0
=======================

BUILD A WINDOWS INSTALLER (.EXE)

Requirements:
- Windows 10/11, 64-bit
- Node.js 22 LTS or newer (npm is included with Node.js)
- Internet connection for the first dependency installation and Electron downloads

Steps:
1. Extract the complete project folder from the ZIP.
2. Open the extracted folder.
3. Double-click build-windows.bat.
4. Wait for dependency installation, automated tests, and Electron Builder.
5. The NSIS installer will be placed in the release folder:
   EmberBlock-New-Era-Setup-0.2.0-x64.exe

The installer is per-user by default, lets the player choose an installation folder,
creates Start Menu and desktop shortcuts, and does not erase launcher data on uninstall.

You can also build from a terminal in this folder:
  npm install
  npm test
  npm run dist:win

The EXE installer is not the same as a portable ZIP. It installs EmberBlock into
Windows and creates shortcuts. The game files and managed Java runtimes are downloaded
by the launcher when needed, not embedded into the installer.

MINECRAFT LAUNCH

- Set one nickname in Settings > Имя в игре (3–16 Latin letters, digits or underscore).
- Create or select a build in Библиотека, wait until it is ready, then press Играть.
- EmberBlock reads the Minecraft version metadata and finds a compatible Java runtime.
  If no compatible runtime exists, it downloads an Eclipse Temurin JRE into the app's
  private runtimes folder. Minecraft 26.3 metadata requires Java 25; other versions use
  their own declared requirement.
- This is offline mode: servers that require Microsoft/Minecraft account authentication
  will not accept this profile. Microsoft sign-in is intentionally absent from this release.

The original Steve/Alex skin features and interactive 3D home character remain unchanged.
Custom PNG skins selected in the launcher are applied to the local offline player in Minecraft
through a launcher-bundled Java agent. No Minecraft mod is installed. This requires Java 17
or newer and targets the Mojang Authlib texture service. It changes the local player rendering;
it does not force arbitrary multiplayer servers or other players' clients to display the skin.

Application data is stored separately under %APPDATA%\EmberblockNewEra.

Ember AI download safety: Ember may propose missing Minecraft files using the fenced ember-downloads plan. The launcher displays a native Windows permission dialog listing every file, destination, reason, and source. No AI-proposed download starts unless the player explicitly approves. Downloads are limited to HTTPS allowlisted Minecraft/Fabric/Forge/Modrinth hosts, game-directory paths, 250 MB per file / 500 MB per request, and verified official SHA-1/SHA-256 checksums. Existing files are backed up before replacement; executable installers and scripts are not launched.
