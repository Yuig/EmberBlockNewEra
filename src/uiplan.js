/* Действия Ember внутри лаунчера. ИИ только предлагает список (блок ember-ui), лаунчер проверяет его
   по белому списку и показывает игроку карточку согласия. Без согласия ничего не выполняется. */
const PANELS = { home: 'Главная', library: 'Библиотека', catalog: 'Каталог', skins: 'Скины', ember: 'Ember AI', settings: 'Настройки' };
const FOLDERS = { game: 'папку игры', mods: 'папку модов', screenshots: 'папку скриншотов', saves: 'папку миров' };
const THEMES = { '': 'авто по часам', morning: 'утро', day: 'день', evening: 'вечер', night: 'ночь' };
const ACCENTS = { '': 'Ember (фиолетовый)', emerald: 'Изумруд', ice: 'Лёд', fire: 'Огонь' };
const SETTINGS = {
  accent: { title: 'цветовую тему', ok: v => Object.hasOwn(ACCENTS, v), show: v => ACCENTS[v] },
  nick: { title: 'ник в игре', ok: v => /^[A-Za-z0-9_]{3,16}$/.test(v), show: v => v },
  saveBg: { title: 'экономию ресурсов в фоне', ok: v => v === '0' || v === '1', show: v => (v === '1' ? 'включить' : 'выключить') },
  memory: { title: 'память для игры (ГБ)', ok: (v, o) => /^([2-9]|1[0-6])$/.test(v) && +v <= Math.max(4, (o.totalGb || 8) - 2), show: v => v + ' ГБ' },
  tray: { title: 'работу в трее', ok: v => v === '0' || v === '1', show: v => (v === '1' ? 'включить' : 'выключить') },
};

/* ---- существующие темы: единственный источник правды для ИИ и для запасного разбора ---- */
const ACCENT_ORDER = ['', 'emerald', 'ice', 'fire'];
const THEME_ORDER = ['', 'morning', 'day', 'evening', 'night'];
const ALIASES = {
  accent: [
    ['emerald', /^(emerald|изумруд[а-яё]*)$/i],
    ['ice', /^(ice|л[её]д|лед[а-яё]*)$/i],
    ['fire', /^(fire|огонь|огн[а-яё]*)$/i],
    ['', /^(default|standard|ember|стандарт[а-яё]*|сброс[а-яё]*)$/i]],
  theme: [
    ['morning', /^(morning|утр[а-яё]*)$/i],
    ['day', /^(day|день|дн[её]м)$/i],
    ['evening', /^(evening|вечер[а-яё]*)$/i],
    ['night', /^(night|ноч[а-яё]*)$/i],
    ['', /^(auto|авто[а-яё]*|по часам)$/i]]
};
function normalizeThemeValue(key, value) {
  const list = key === 'accent' ? ACCENTS : key === 'theme' ? THEMES : null;
  if (!list) return value;
  const v = String(value ?? '').trim().toLowerCase();
  if (Object.hasOwn(list, v)) return v;
  for (const [k, re] of ALIASES[key]) if (re.test(v)) return k;
  return value;
}
function themeList() {
  return 'Доступные цвета: ' + ACCENT_ORDER.map(k => ACCENTS[k]).join(', ') + '.';
}
/* Разбор просьбы игрока «смени тему». Возвращает { key, value, label } для существующей темы,
   { unknown: true } если игрок просит тему, которой нет, или null, если это не просьба про тему. */
const ACCENT_LABEL = { '': 'стандартный акцент', emerald: 'акцент «Изумруд»', ice: 'акцент «Лёд»', fire: 'акцент «Огонь»' };
const THEME_LABEL = { '': 'фон «Авто по часам»', morning: 'тема «Утро»', day: 'тема «День»', evening: 'тема «Вечер»', night: 'тема «Ночь»' };
function themeFromText(text, current = {}) {
  const t = String(text || '').toLowerCase();
  if (!/(?:^|[^а-яё])(?:тем[ауеыо]|акцент|цвет|оформлен|фон)/.test(t)) return null;
  const accents = [['emerald', /изумруд|emerald|зел[её]н/], ['ice', /л[её]д(?!ь)|\bice\b|голуб|син[иеяю]/], ['fire', /огон|огн|\bfire\b|красн|оранж/], ['', /сброс|стандарт|по умолчанию|фиолет/]];
  for (const [v, re] of accents) if (re.test(t)) return { key: 'accent', value: v, label: ACCENT_LABEL[v] };
  /* «другую / любую»: берём следующую по кругу из существующих, без случайного выбора */
  if (/друг(?:ую|ой)|любую|случайн|как-нибудь|на что-нибудь|поменяй|смени|измени/.test(t) && /(?:^|[^а-яё])(?:тем[ауеыо]|цвет|акцент)/.test(t) && !/фон|небо|время суток/.test(t)) {
    const i = ACCENT_ORDER.indexOf(current.accent || ''), v = ACCENT_ORDER[(i + 1) % ACCENT_ORDER.length];
    return { key: 'accent', value: v, label: ACCENT_LABEL[v], cycled: true };
  }
  return null;
}
/* игрок назвал цвет или стиль, которых в лаунчере нет (розовая, жёлтая, неоновая…) */
function unknownThemeRequest(text) {
  const t = String(text || '').toLowerCase();
  if (!/(?:^|[^а-яё])(?:тем[ауеыо]|акцент|цвет)/.test(t)) return false;
  return /(?:^|[^а-яё])(?:ноч|т[её]мн|утр|вечер|дневн|светл|розов|жёлт|желт|чёрн|черн|бел|серую|серый|коричн|бирюз|малинов|золот|радужн|неонов|pink|yellow|black|white|gray|grey|gold|rainbow|neon)/.test(t);
}
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

function buildUiPlan(raw, { builds = [], versions = null, totalGb = 8 } = {}) {
  const list = Array.isArray(raw?.actions) ? raw.actions : [];
  if (!list.length) throw new Error('в плане нет действий');
  if (list.length > 6) throw new Error('за один раз можно не больше 6 действий');
  const byId = id => builds.find(b => b.id === id);
  const need = id => { const b = byId(str(id, 40)); if (!b) throw new Error('неизвестная сборка'); return b; };
  const out = list.map(a => {
    const reason = str(a?.reason, 200);
    switch (a?.type) {
      case 'panel': {
        const p = str(a.panel, 20);
        if (!Object.hasOwn(PANELS, p)) throw new Error('неизвестный раздел');
        return { type: 'panel', panel: p, label: `Открыть раздел «${PANELS[p]}»`, reason };
      }
      case 'open-build': { const b = need(a.build); return { type: 'open-build', build: b.id, label: `Открыть страницу сборки «${b.name}»`, reason }; }
      case 'select-build': { const b = need(a.build); return { type: 'select-build', build: b.id, label: `Выбрать сборку «${b.name}» для игры`, reason }; }
      case 'play': {
        const b = need(a.build);
        if (!b.ready) throw new Error(`сборка «${b.name}» ещё не скачана`);
        return { type: 'play', build: b.id, label: `Запустить Minecraft: «${b.name}»`, reason, risky: true };
      }
      case 'create-build': {
        const name = str(a.name, 40), version = str(a.version, 30), loader = str(a.loader, 10);
        if (!name) throw new Error('у новой сборки нет названия');
        if (!['vanilla', 'fabric'].includes(loader)) throw new Error('загрузчик — vanilla или fabric');
        if (!/^[\w.\-+ ]{1,30}$/.test(version)) throw new Error('неверная версия Minecraft');
        return { type: 'create-build', name, version, loader, label: `Создать сборку «${name}» (${version}, ${loader === 'fabric' ? 'Fabric' : 'Vanilla'}) и скачать её`, reason, risky: true };
      }
      case 'migrate-build': {
        const b = need(a.build), version = str(a.version, 30);
        if (!/^\d+\.\d+(\.\d+)?$/.test(version)) throw new Error('неверная версия Minecraft');
        if (b.loader !== 'fabric') throw new Error('переносить можно только сборку Fabric');
        return { type: 'migrate-build', build: b.id, version, label: `Создать копию «${b.name}» на Minecraft ${version} и перенести моды, которые уже вышли под эту версию (старая сборка останется)`, reason, risky: true };
      }
      case 'setting': {
        const key = str(a.key, 20), s = Object.hasOwn(SETTINGS, key) ? SETTINGS[key] : null;
        /* ИИ мог назвать тему по-своему («blue», «тёмная»): приводим к существующей, а выдуманную отклоняем */
        const value = normalizeThemeValue(key, typeof a.value === 'string' ? a.value.trim() : '');
        if (s && (key === 'accent' || key === 'theme') && !s.ok(value, { totalGb })) throw new Error(`такой темы нет. ${themeList()}`);
        if (!s || !s.ok(value, { totalGb })) throw new Error('такую настройку менять нельзя');
        return { type: 'setting', key, value, label: `Изменить ${s.title}: ${s.show(value)}`, reason };
      }
      case 'open-folder': {
        const what = str(a.what, 12);
        if (!Object.hasOwn(FOLDERS, what)) throw new Error('неизвестная папка');
        const b = a.build ? need(a.build) : null;
        return { type: 'open-folder', what, build: b?.id || '', label: `Открыть ${FOLDERS[what]}${b ? ` сборки «${b.name}»` : ''} в проводнике`, reason };
      }
      case 'add-mods': {
        const b = need(a.build);
        if (b.loader !== 'fabric') throw new Error('моды ставятся только в сборку Fabric');
        const mods = Array.isArray(a.mods) ? [...new Set(a.mods.map(m => str(m, 64).toLowerCase()))].filter(Boolean) : [];
        if (!mods.length || mods.length > 8 || mods.some(m => !/^[\w-]{2,64}$/.test(m))) throw new Error('нужно от 1 до 8 модов (короткие имена с Modrinth)');
        return { type: 'add-mods', build: b.id, mods, label: `Установить в «${b.name}» моды: ${mods.join(', ')} (с нужными библиотеками)`, reason, risky: true };
      }
      case 'look':
        return { type: 'look', label: 'Посмотреть на экран лаунчера (скриншот отправится только в Ember)', reason };
      default: throw new Error('неизвестное действие');
    }
  });
  return { actions: out };
}
module.exports = { buildUiPlan, PANELS, SETTINGS, normalizeThemeValue, themeFromText, unknownThemeRequest, themeList };
