/* EmberBlock: сервер входа через Telegram (Cloudflare Worker + KV).
   Поток: лаунчер создаёт одноразовый код, открывает t.me/<бот>?start=<код>. Игрок нажимает «Старт» в боте,
   бот записывает пользователя в KV под этим кодом, а лаунчер забирает его через /auth/poll.
   Переменные: BOT_TOKEN (секрет), WEBHOOK_SECRET (секрет), BOT_USERNAME, DEV_IDS (необязательно: Telegram-ID разработчиков через запятую).
   Привязки: AUTH (KV), PENDING и PROFILE (Durable Object: ожидание входа и достижения игрока).
   POST /me/sync (заголовок Authorization: Bearer <токен из входа>) сохраняет достижения на аккаунт Telegram и возвращает полный список. Подтверждение входа лежит в Durable Object, потому что он читается сразу,
   а KV на другом краю сети может отдавать «пусто» до минуты, и лаунчер долго ждал бы после нажатия «Старт». */
const CODE = /^[a-f0-9]{32}$/;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const rand = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };

/* ответ боту не должен ломать вход, поэтому ошибки Telegram глотаем */
async function tg(env, method, payload) {
  try { return await (await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })).json(); } catch { return null; }
}
const say = (env, chat, text, extra = {}) => tg(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', ...extra });
const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/* одно ожидающее подтверждение входа; живёт 10 минут и выдаётся ровно один раз */
export class Pending {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const op = new URL(req.url).pathname;
    if (op === '/put') { await this.state.storage.put('v', await req.json()); await this.state.storage.setAlarm(Date.now() + 10 * 60 * 1000); return new Response('ok'); }
    if (op === '/take') {
      const v = await this.state.storage.get('v');
      if (v === undefined) return new Response('null');
      await this.state.storage.deleteAlarm(); await this.state.storage.deleteAll();
      return new Response(JSON.stringify(v));
    }
    return new Response('not found', { status: 404 });
  }
  async alarm() { await this.state.storage.deleteAll(); }
}

/* запасной путь на случай, если Durable Object не подключён: обычный KV (может отставать до 30 секунд) */
const pend = {
  async put(env, code, v) {
    if (env.PENDING) return env.PENDING.get(env.PENDING.idFromName(code)).fetch('https://pending/put', { method: 'POST', body: JSON.stringify(v) });
    return env.AUTH.put('c:' + code, JSON.stringify(v), { expirationTtl: 600 });
  },
  async take(env, code) {
    if (env.PENDING) return (await env.PENDING.get(env.PENDING.idFromName(code)).fetch('https://pending/take')).json();
    const v = await env.AUTH.get('c:' + code, { type: 'json', cacheTtl: 30 });
    if (v) await env.AUTH.delete('c:' + code);
    return v;
  }
};
/* достижения игрока на его Telegram-аккаунте: слияние «кто раньше получил»; ключ Durable Object - Telegram-ID */
const BADGES = ['ny2027', 'builder', 'painter', 'linked'];
const only = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => BADGES.includes(k)));
const mergeBadges = (cur, incoming) => {
  const now = new Date().toISOString();
  for (const [k, v] of Object.entries(incoming && typeof incoming === 'object' ? incoming : {})) {
    if (!BADGES.includes(k)) continue;
    const t = Date.parse(v), iso = Number.isFinite(t) && t <= Date.now() ? new Date(t).toISOString() : now;
    if (!cur[k] || iso < cur[k]) cur[k] = iso;
  }
  return cur;
};
export class Profile {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const op = new URL(req.url).pathname, st = this.state.storage, out = o => new Response(JSON.stringify(o));
    if (op === '/sync') {
      const inc = await req.json().catch(() => ({}));
      const cur = mergeBadges(only(await st.get('b')), inc.badges);
      await st.put('b', cur);
      if (typeof inc.title === 'string') await st.put('t', inc.title);
      return out({ badges: only(cur), title: await st.get('t') });
    }
    if (op === '/get') return out({ badges: only(await st.get('b')), title: await st.get('t'), gen: (await st.get('g')) || 0 });
    if (op === '/title') { const b = await req.json().catch(() => ({})); await st.put('t', String(b.title || '')); return out({ ok: true }); }
    if (op === '/bump') { const g = ((await st.get('g')) || 0) + 1; await st.put('g', g); return out({ gen: g }); } /* все выданные токены перестают подходить */
    if (op === '/wipe') { const g = ((await st.get('g')) || 0) + 1; await st.deleteAll(); await st.put('g', g); return out({ gen: g }); }
    return new Response('not found', { status: 404 });
  }
}
const profiles = {
  stub: (env, id) => env.PROFILE.get(env.PROFILE.idFromName(String(id))),
  async call(env, id, op, body) { return (await this.stub(env, id).fetch('https://profile' + op, { method: 'POST', body: JSON.stringify(body || {}) })).json(); },
  async sync(env, id, incoming) {
    if (env.PROFILE) return this.call(env, id, '/sync', incoming);
    const cur = mergeBadges(only(await env.AUTH.get('b:' + id, { type: 'json' })), incoming.badges); /* запасной путь без Durable Object */
    await env.AUTH.put('b:' + id, JSON.stringify(cur));
    if (typeof incoming.title === 'string') await env.AUTH.put('t:' + id, incoming.title);
    const title = await env.AUTH.get('t:' + id);
    return { badges: only(cur), title: title === null ? undefined : title };
  },
  async get(env, id) {
    if (env.PROFILE) return this.call(env, id, '/get');
    const title = await env.AUTH.get('t:' + id), gen = await env.AUTH.get('g:' + id);
    return { badges: only(await env.AUTH.get('b:' + id, { type: 'json' })), title: title === null ? undefined : title, gen: Number(gen) || 0 };
  },
  async gen(env, id) { return (await this.get(env, id)).gen; },
  async setTitle(env, id, title) { if (env.PROFILE) return this.call(env, id, '/title', { title }); await env.AUTH.put('t:' + id, title); },
  async bump(env, id) {
    if (env.PROFILE) return (await this.call(env, id, '/bump')).gen;
    const g = (await this.gen(env, id)) + 1; await env.AUTH.put('g:' + id, String(g)); return g;
  },
  async wipe(env, id) {
    if (env.PROFILE) return (await this.call(env, id, '/wipe')).gen;
    const g = await this.bump(env, id); await env.AUTH.delete('b:' + id); await env.AUTH.delete('t:' + id); return g;
  }
};

/* токен входа подписан секретом сервера, поэтому его проверка не требует хранилища и работает сразу после входа */
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const sign = async (env, id, gen = 0) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(env.WEBHOOK_SECRET)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('ember-id:' + id + (gen ? ':' + gen : '')))).slice(0, 48);
};
/* поколение токенов растёт, когда игрок нажимает «Выйти везде» в боте: старые токены сразу перестают работать */
const makeToken = async (env, id) => { const g = await profiles.gen(env, id); return g ? `${id}.${g}.${await sign(env, id, g)}` : `${id}.${await sign(env, id, 0)}`; };
const whoIs = async (env, req) => {
  const m = /^Bearer (\d{1,20})\.(?:(\d{1,6})\.)?([a-f0-9]{48})$/.exec(req.headers.get('authorization') || ''); if (!m) return '';
  const gen = Number(m[2] || 0), good = await sign(env, m[1], gen); let diff = 0; for (let i = 0; i < 48; i++) diff |= good.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff === 0 && (await profiles.gen(env, m[1])) === gen ? m[1] : '';
};

const DEV_DEFAULT = '8575477136,8228493894'; /* Telegram-ID автора лаунчера: @LXEWUXY и второй аккаунт @LXEWUXY_tvink */
const isDev = (env, id) => (String(env.DEV_IDS || '') + ',' + DEV_DEFAULT).split(',').map(s => s.trim()).filter(Boolean).includes(String(id));

/* ---------- управление аккаунтом из бота ---------- */
const NAMES = { dev: 'Разработчик', ny2027: 'Встретил 2027', builder: 'Строитель', painter: 'Художник', linked: 'На связи' };
const MENU = { inline_keyboard: [[{ text: '👤 Профиль', callback_data: 'm:profile' }, { text: '🏷 Титул', callback_data: 'm:title' }], [{ text: '🚪 Выйти везде', callback_data: 'm:logout' }, { text: '🗑 Удалить данные', callback_data: 'm:delete' }]] };
const fmtDate = iso => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const earnedIds = (env, id, d) => [...(isDev(env, id) ? ['dev'] : []), ...BADGES.filter(b => d.badges[b])];

async function profileText(env, from) {
  const d = await profiles.get(env, from.id), dev = isDev(env, from.id), got = earnedIds(env, from.id, d);
  const all = [...(dev ? ['dev'] : []), ...BADGES], since = dev ? '2026-11-07T12:00:00Z' : d.badges.linked;
  const title = d.title && NAMES[d.title] ? NAMES[d.title] : 'Игрок';
  return ['<b>Ember ID</b>', 'Имя: ' + esc([from.first_name, from.last_name].filter(Boolean).join(' ')), 'Юзернейм: ' + (from.username ? '@' + esc(from.username) : 'нет'),
    'Telegram ID: <code>' + from.id + '</code>', 'Титул: ' + title, since ? 'В лаунчере с ' + fmtDate(since) : 'В лаунчер ещё не входили', '',
    `Достижения: ${got.length}/${all.length}`, ...all.map(b => (got.includes(b) ? '✅ ' : '▫️ ') + NAMES[b])].join('\n');
}
async function titleView(env, from) {
  const d = await profiles.get(env, from.id), got = earnedIds(env, from.id, d), cur = d.title || '';
  if (!got.length) return { text: 'Пока нет титулов. Достижения вы получаете в лаунчере, и после этого их можно выбрать здесь.', markup: undefined };
  const rows = got.map(b => ({ text: (cur === b ? '✓ ' : '') + NAMES[b], callback_data: 't:' + b })), kb = [];
  for (let i = 0; i < rows.length; i += 2) kb.push(rows.slice(i, i + 2));
  kb.push([{ text: (cur === '' ? '✓ ' : '') + 'Без титула', callback_data: 't:' }]);
  return { text: 'Выберите титул. Лаунчер подхватит его при следующем открытии профиля.', markup: { inline_keyboard: kb } };
}
const CONFIRM_LOGOUT = { text: 'Выйти из Ember ID на всех устройствах? Лаунчеры попросят войти заново. Достижения и титул сохранятся.', markup: { inline_keyboard: [[{ text: 'Да, выйти', callback_data: 'lo:y' }, { text: 'Отмена', callback_data: 'x' }]] } };
const CONFIRM_DELETE = { text: '⚠️ Удалить с сервера достижения и титул, а также выйти на всех устройствах? Файлы на вашем компьютере не затрагиваются. Это нельзя отменить.', markup: { inline_keyboard: [[{ text: 'Удалить', callback_data: 'del:y' }, { text: 'Отмена', callback_data: 'x' }]] } };

async function onCommand(env, chat, from, cmd) {
  if (cmd === 'id') return say(env, chat, 'Ваш Telegram ID: <code>' + from.id + '</code>');
  if (cmd === 'profile') return say(env, chat, await profileText(env, from), { reply_markup: MENU });
  if (cmd === 'title') { const v = await titleView(env, from); return say(env, chat, v.text, v.markup ? { reply_markup: v.markup } : {}); }
  if (cmd === 'logout') return say(env, chat, CONFIRM_LOGOUT.text, { reply_markup: CONFIRM_LOGOUT.markup });
  if (cmd === 'delete') return say(env, chat, CONFIRM_DELETE.text, { reply_markup: CONFIRM_DELETE.markup });
  return say(env, chat, 'Я управляю вашим Ember ID. Чтобы войти в лаунчер, нажмите «Войти с Ember ID» в нём.\n\n/profile: ваш профиль и достижения\n/title: выбрать титул\n/logout: выйти на всех устройствах\n/delete: удалить данные с сервера\n/id: ваш Telegram ID', { reply_markup: MENU });
}
async function onButton(env, q) {
  await tg(env, 'answerCallbackQuery', { callback_query_id: q.id });
  const from = q.from, m = q.message; if (!from || !m || m.chat.type !== 'private') return;
  const chat = m.chat.id, data = String(q.data || ''), edit = (v, extra = {}) => tg(env, 'editMessageText', { chat_id: chat, message_id: m.message_id, text: v.text || v, parse_mode: 'HTML', ...(v.markup ? { reply_markup: v.markup } : {}), ...extra });
  if (data.startsWith('m:')) return onCommand(env, chat, from, data.slice(2));
  if (data === 'x') return edit('Отменено.');
  if (data.startsWith('t:')) {
    const id = data.slice(2), d = await profiles.get(env, from.id);
    if (id !== '' && !earnedIds(env, from.id, d).includes(id)) return edit('Этого титула у вас пока нет.');
    await profiles.setTitle(env, from.id, id);
    return edit('Титул: <b>' + (id ? NAMES[id] : 'Игрок') + '</b>. Лаунчер подхватит его при следующем открытии профиля.');
  }
  if (data === 'lo:y') { await profiles.bump(env, from.id); return edit('Готово: вы вышли на всех устройствах. Чтобы войти снова, нажмите «Войти с Ember ID» в лаунчере.'); }
  if (data === 'del:y') { await profiles.wipe(env, from.id); return edit('Данные удалены с сервера, вы вышли на всех устройствах.'); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/auth/info' && req.method === 'GET') return json({ bot: env.BOT_USERNAME });

    if (url.pathname === '/me/sync' && req.method === 'POST') {
      const id = await whoIs(env, req); if (!id) return json({ error: 'unauthorized' }, 401);
      const body = await req.json().catch(() => ({})), t = body && typeof body.title === 'string' ? body.title : undefined;
      const title = t !== undefined && (t === '' || BADGES.includes(t) || (t === 'dev' && isDev(env, id))) ? t : undefined; /* титул можно выбрать только из существующих */
      const out = await profiles.sync(env, id, { badges: body.badges, title });
      return json({ badges: out.badges, title: out.title, dev: isDev(env, id) });
    }

    if (url.pathname === '/auth/poll' && req.method === 'GET') {
      const code = url.searchParams.get('code') || '';
      if (!CODE.test(code)) return json({ error: 'bad code' }, 400);
      const v = await pend.take(env, code); /* выдаётся один раз */
      if (!v) return json({ pending: true });
      return json({ user: v.user, token: v.token, dev: !!v.dev });
    }

    if (url.pathname === '/tg/webhook' && req.method === 'POST') {
      if (req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      const u = await req.json().catch(() => null); if (!u) return json({ ok: true });
      if (u.callback_query) { await onButton(env, u.callback_query); return json({ ok: true }); }
      const m = u.message;
      if (!m || !m.from || m.chat.type !== 'private') return json({ ok: true });
      const text = String(m.text || '').trim(), start = /^\/start(?:@\w+)?\s+([a-f0-9]{32})$/.exec(text);
      if (!start) { const c = /^\/(\w+)(?:@\w+)?/.exec(text); await onCommand(env, m.chat.id, m.from, c ? c[1].toLowerCase() : ''); return json({ ok: true }); }
      const user = { id: String(m.from.id), name: [m.from.first_name, m.from.last_name].filter(Boolean).join(' ').slice(0, 64), username: m.from.username || '' };
      const token = await makeToken(env, user.id);
      await pend.put(env, start[1], { user, token, dev: isDev(env, user.id) });
      await say(env, m.chat.id, 'Готово! Ember ID подтверждён: ' + esc(user.name || user.username) + '. Можно вернуться в лаунчер.\n\nУправлять аккаунтом можно здесь же: /profile, /title, /logout.');
      return json({ ok: true });
    }
    return json({ error: 'not found' }, 404);
  }
};
