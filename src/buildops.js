/* страница сборки и её настройки */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { readZip, readNBT } = require('./files');
const { createModrinth, TYPES } = require('./modrinth');

const OPTIMIZE = ['sodium', 'lithium', 'ferrite-core'];

function createBuildOps(c) {
  const { store, findBuild, instance, saveStore, safeName, stat, list, trash, dataDir } = c;
  const modrinth = createModrinth(c.fetchImpl);
  const reference = path.join(dataDir, 'reference-options.txt');
  const sub = (id, dir) => path.join(instance(id), dir);
  const dirOf = type => { if (!Object.hasOwn(TYPES, type)) throw new Error('Неизвестный раздел'); return TYPES[type]; };

  function size(dir, left = { n: 20000 }) {
    let sum = 0;
    for (const e of list(dir)) {
      if (left.n-- <= 0) break;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) sum += size(p, left); else if (e.isFile()) sum += stat(p)?.size || 0;
    }
    return sum;
  }

  function content(id) {
    const meta = findBuild(id).content || {}, out = [];
    for (const [type, dir] of Object.entries(TYPES)) for (const e of list(sub(id, dir))) {
      if (!e.isFile() || !(type === 'mod' ? /\.jar(\.disabled)?$/i : type === 'modpack' ? /\.mrpack(\.disabled)?$/i : /\.zip(\.disabled)?$/i).test(e.name)) continue;
      const clean = e.name.replace(/\.disabled$/i, ''), m = meta[dir + '/' + clean] || {};
      out.push({ type, name: e.name, title: m.title || clean, icon: m.icon || '', project: m.project || '', size: stat(path.join(sub(id, dir), e.name))?.size || 0, off: clean !== e.name });
    }
    return out.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }
  function target(id, q) {
    const name = q.get('name') || '', p = path.join(sub(id, dirOf(q.get('type'))), name);
    if (!safeName(name) || !stat(p)?.isFile()) throw new Error('Файл не найден');
    return p;
  }
  function toggle(id, q) {
    const from = target(id, q), to = /\.disabled$/i.test(from) ? from.slice(0, -9) : from + '.disabled';
    if (fs.existsSync(to)) throw new Error('Файл с таким именем уже есть');
    try { fs.renameSync(from, to); } catch { throw new Error('Не получилось переименовать. Закройте игру и попробуйте снова'); }
  }
  function add(id, name, hint, body) {
    if (!safeName(name) || !/\.(jar|zip|mrpack)$/i.test(name)) throw new Error('Нужен файл .jar, .zip или .mrpack');
    if (body.length > 300 << 20 || body.length < 22 || body.readUInt16LE(0) !== 0x4b50) throw new Error('Это не архив jar/zip: ' + name);
    let type = hint && Object.hasOwn(TYPES, hint) ? hint : 'mod';
    if (/\.(zip|mrpack)$/i.test(name)) {
      if (/\.mrpack$/i.test(name)) type = 'modpack';
      else type = ['shader','resourcepack','datapack'].includes(hint) ? hint : ''; 
      if (!type) {
        const tmp = path.join(dataDir, 'check-' + crypto.randomBytes(4).toString('hex') + '.zip');
        fs.writeFileSync(tmp, body);
        try { type = readZip(tmp)('pack.mcmeta') ? 'resourcepack' : 'shader'; } catch { type = 'resourcepack'; } finally { fs.unlinkSync(tmp); }
      }
    }
    if (type === 'mod' && findBuild(id).loader !== 'fabric') throw new Error('Это Vanilla: моды в ней не работают. Смените загрузчик на Fabric в настройках сборки');
    fs.mkdirSync(sub(id, TYPES[type]), { recursive: true });
    try { fs.writeFileSync(path.join(sub(id, TYPES[type]), name), body, { flag: 'wx' }); } catch { throw new Error('Такой файл уже есть: ' + name); }
    return { type };
  }

  function files(id, rel) {
    const root = instance(id), dir = path.resolve(root, rel || '.');
    if (dir !== path.resolve(root) && !dir.startsWith(path.resolve(root) + path.sep)) throw new Error('Неверный путь');
    return { files: list(dir).filter(e => e.isFile() || e.isDirectory()).map(e => ({ name: e.name, dir: e.isDirectory(), size: e.isFile() ? stat(path.join(dir, e.name))?.size || 0 : 0 }))
      .sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name)).slice(0, 500) };
  }
  function log(id) {
    const p = path.join(instance(id), 'logs', 'latest.log'), s = stat(p);
    if (!s) return { text: '' };
    const n = Math.min(s.size, 120000), buf = Buffer.alloc(n), fd = fs.openSync(p, 'r');
    try { fs.readSync(fd, buf, 0, n, s.size - n); } finally { fs.closeSync(fd); }
    return { text: buf.toString('utf8') };
  }
  const details = id => ({ size: size(instance(id)), servers: (readNBT(path.join(instance(id), 'servers.dat')).servers || []).filter(x => x?.ip).map(x => ({ name: x.name || '', ip: x.ip })),
    totalMemory: Math.round(os.totalmem() / 1073741824), reference: fs.existsSync(reference), options: fs.existsSync(path.join(instance(id), 'options.txt')) });

  /* ---------- настройки сборки ---------- */
  function update(id, body) {
    const b = findBuild(id), s = JSON.parse(body.toString('utf8'));
    if (typeof s.name === 'string' && s.name.trim()) b.name = Array.from(s.name.trim()).slice(0, 32).join('');
    if (s.icon) b.icon = c.cleanIcon(s.icon);
    if (typeof s.pinned === 'boolean') b.pinned = s.pinned;
    if (Number.isInteger(s.memory)) b.memory = s.memory ? Math.min(64, Math.max(1, s.memory)) : 0;
    if (['', 'g1', 'zgc'].includes(s.gc)) b.gc = s.gc;
    if (typeof s.args === 'string') b.args = s.args.replace(/[\r\n]+/g, ' ').trim().slice(0, 500);
    if (typeof s.javaPath === 'string') b.javaPath = s.javaPath.trim().replace(/^"+|"+$/g, '').slice(0, 500);
    saveStore();
    return b;
  }
  async function copy(id) {
    const b = findBuild(id);
    if (!b.ready) throw new Error('Сначала докачайте сборку');
    const n = { ...structuredClone(b), id: crypto.randomBytes(6).toString('hex'), name: Array.from(b.name + ' — копия').slice(0, 32).join(''), created: Date.now(), lastPlayed: 0, pinned: false };
    const from = instance(id);
    store.builds.push(n);
    try { if (fs.existsSync(from)) await fsp.cp(from, instance(n.id), { recursive: true }); }
    catch (e) { store.builds = store.builds.filter(x => x !== n); throw e; }
    saveStore();
    return n;
  }
  function remember(id) {
    try { fs.copyFileSync(path.join(instance(id), 'options.txt'), reference); }
    catch { throw new Error('В этой сборке ещё нет настроек. Запустите игру один раз и выйдите из неё'); }
  }
  function apply(id) {
    if (!fs.existsSync(reference)) throw new Error('Эталон ещё не сохранён');
    const to = path.join(instance(id), 'options.txt');
    fs.mkdirSync(instance(id), { recursive: true });
    if (fs.existsSync(to)) fs.copyFileSync(to, to + '.ember-backup');
    fs.copyFileSync(reference, to);
  }

  /* ---------- Modrinth ---------- */
  const installed = id => content(id).map(x => x.project).filter(Boolean);
  async function installOne(b, project, type, versionId, seen, done) {
    if (seen.has(project) || seen.size > 40) return;
    seen.add(project);
    const meta = await modrinth.info(project);
    if (installed(b.id).includes(meta.id)) return;
    const v = await modrinth.latest(meta.id, type, b.version, b.loader);
    if (!v) throw new Error(`У «${meta.title}» нет подходящего файла для Minecraft ${b.version}`);
    const file = await modrinth.download(v), dir = TYPES[type];
    fs.mkdirSync(sub(b.id, dir), { recursive: true });
    const dest = path.join(sub(b.id, dir), file.name);
    if (!fs.existsSync(dest) && !fs.existsSync(dest + '.disabled')) fs.writeFileSync(dest, file.body);
    (b.content ||= {})[dir + '/' + file.name] = { project: meta.id, version: v.id, title: meta.title, icon: /^https:\/\/cdn\.modrinth\.com\//.test(meta.icon_url) ? meta.icon_url : '' };
    saveStore(); done.push(meta.title);
    if (type !== 'modpack' && type !== 'datapack') for (const d of v.dependencies || []) if (d.dependency_type === 'required' && d.project_id) await installOne(b, d.project_id, 'mod', d.version_id, seen, done);
  }
  async function install(id, project, type) {
    const b = findBuild(id), done = [];
    dirOf(type);
    if (type === 'mod' && b.loader !== 'fabric') throw new Error('Моды работают только в сборке Fabric');
    await installOne(b, project, type, '', new Set(), done);
    return { done, storedOnly: type === 'modpack' || type === 'datapack' };
  }
  async function optimize(id) {
    const b = findBuild(id), done = [], skipped = [], seen = new Set();
    if (b.loader !== 'fabric') throw new Error('Оптимизация работает только в сборке Fabric');
    for (const p of OPTIMIZE) try { await installOne(b, p, 'mod', '', seen, done); } catch (e) { skipped.push(e.message); }
    if (!done.length && skipped.length) throw new Error(skipped[0]);
    return { done, skipped };
  }
  async function updates(id, apply_) {
    const b = findBuild(id), found = [];
    for (const item of content(id).filter(x => x.project)) {
      const dir = TYPES[item.type], clean = item.name.replace(/\.disabled$/i, ''), meta = b.content[dir + '/' + clean];
      const v = await modrinth.latest(item.project, item.type, b.version, b.loader);
      if (!v || v.id === meta.version) continue;
      found.push(item.title);
      if (!apply_) continue;
      const file = await modrinth.download(v);
      /* сначала новый файл, старый убираем только после успешной записи */
      fs.writeFileSync(path.join(sub(id, dir), file.name + (item.off ? '.disabled' : '')), file.body);
      if (file.name !== clean) { await trash(path.join(sub(id, dir), item.name)); delete b.content[dir + '/' + clean]; }
      b.content[dir + '/' + file.name] = { ...meta, version: v.id };
      saveStore();
    }
    return { found };
  }

  /* подбор модов для Ember: поиск уже фильтрует по версии Minecraft и загрузчику сборки */
  async function suggest(buildId, queries) {
    const b = findBuild(buildId);
    if (b.loader !== 'fabric') throw new Error('Моды можно подбирать только для сборки Fabric');
    const have = new Set(installed(b.id)), rows = [], seen = new Set();
    for (const query of queries.slice(0, 4)) {
      const r = await modrinth.search({ type: 'mod', query: String(query).slice(0, 80), sort: 'relevance', limit: 10, offset: 0, categories: [], version: b.version, loader: b.loader });
      for (const h of r.hits.slice(0, 6)) if (!seen.has(h.id)) { seen.add(h.id); rows.push({ slug: h.slug, title: h.title, description: String(h.description || '').slice(0, 140), downloads: h.downloads, tags: h.tags, installed: have.has(h.id) }); }
    }
    return { build: { id: b.id, name: b.name, version: b.version, loader: b.loader }, rows };
  }
  /* проверка перед согласием: у каждого мода должна быть версия под Minecraft и загрузчик сборки */
  async function verifyMods(buildId, slugs) {
    const b = findBuild(buildId), ok = [], bad = [];
    for (const slug of slugs.slice(0, 8)) {
      try {
        const meta = await modrinth.info(slug);
        if (meta.project_type !== 'mod') { bad.push({ slug, why: 'это не мод' }); continue; }
        const v = await modrinth.latest(meta.id, 'mod', b.version, b.loader);
        if (!v) { bad.push({ slug, why: `нет версии под Minecraft ${b.version} (${b.loader})` }); continue; }
        ok.push({ slug: meta.slug || slug, title: meta.title, version: v.version_number, deps: (v.dependencies || []).filter(d => d.dependency_type === 'required').length, installed: installed(b.id).includes(meta.id) });
      } catch (e) { bad.push({ slug, why: e.message }); }
    }
    return { ok, bad };
  }

  /* какие из установленных модов уже вышли под другую версию Minecraft */
  async function upgradeReport(buildId, version) {
    const b = findBuild(buildId), ok = [], missing = [];
    const rows = content(b.id).filter(x => x.type === 'mod' && !x.off);
    for (const x of rows.slice(0, 80)) {
      if (!x.project) { missing.push({ project: '', title: x.title, why: 'установлен вручную, версию не проверить' }); continue; }
      try { (await modrinth.latest(x.project, 'mod', version, b.loader) ? ok : missing).push({ project: x.project, title: x.title, why: 'нет версии под ' + version }); }
      catch (e) { missing.push({ project: x.project, title: x.title, why: e.message }); }
    }
    return { build: { id: b.id, name: b.name, version: b.version, loader: b.loader }, version, ok, missing };
  }
  async function installProjects(b, projects) {
    const seen = new Set(), done = [], failed = [];
    for (const p of projects) { try { await installOne(b, p, 'mod', null, seen, done); } catch (e) { failed.push(p); } }
    return { done, failed };
  }
  /* краткий список модов для гида Ember: только названия, без сети */
  const modTitles = id => content(id).filter(x => x.type === 'mod').map(x => x.title + (x.off ? ' (выключен)' : ''));

  const id = q => findBuild(q.get('build') || '').id;
  return {
    reference, suggest, verifyMods, upgradeReport, installProjects, modTitles,
    size,
    routes: {
      'GET build': q => details(id(q)),
      'GET content': q => ({ content: content(id(q)) }),
      'POST content/toggle': q => toggle(id(q), q),
      'POST content/delete': async q => { await trash(target(id(q), q)); },
      'POST content/add': (q, body) => add(id(q), q.get('name') || '', q.get('type') || '', body),
      'GET files': q => files(id(q), q.get('dir') || ''),
      'GET log': q => log(id(q)),
      'POST builds/update': (q, body) => update(id(q), body),
      'POST builds/copy': q => copy(id(q)),
      'POST reference/save': q => remember(id(q)),
      'POST reference/apply': q => apply(id(q)),
      'GET modrinth/search': q => {
        const b = findBuild(id(q));
        return modrinth.search({ type: q.get('type'), query: q.get('query') || '', sort: q.get('sort'), limit: Number(q.get('limit')), offset: Number(q.get('offset')),
          categories: (q.get('categories') || '').split(',').filter(Boolean).slice(0, 8), version: b.version, loader: b.loader }).then(r => ({ ...r, installed: installed(b.id) }));
      },
      'POST modrinth/install': q => install(id(q), q.get('project') || '', q.get('type') || ''),
      'POST modrinth/optimize': q => optimize(id(q)),
      'POST modrinth/updates': q => updates(id(q), q.get('apply') === '1'),
    },
  };
}
module.exports = { createBuildOps };
