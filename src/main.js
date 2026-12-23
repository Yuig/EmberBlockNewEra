/* Точка входа. Один exe играет три роли: лаунчер, установщик (Setup.exe) и деинсталлятор (--uninstall). */
const { app } = require('electron');
const path = require('path');
const { detectMode } = require('./setup/core');

const flags = detectMode({ argv: process.argv, isPackaged: app.isPackaged, execDir: path.dirname(process.execPath) });
if (flags.mode === 'launcher') require('./launcher');
else require('./setup/main').run(flags);
