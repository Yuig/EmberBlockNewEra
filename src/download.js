/* скачивание Vanilla и Fabric только с официальных серверов */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const HOSTS = new Set(['piston-meta.mojang.com', 'piston-data.mojang.com', 'launchermeta.mojang.com', 'launcher.mojang.com',
  'libraries.minecraft.net', 'resources.download.minecraft.net', 'meta.fabricmc.net', 'maven.fabricmc.net']);
const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const OS = { win32: 'windows', darwin: 'osx', linux: 'linux' }[process.platform] || 'linux';
const safeId = s => typeof s === 'string' && /^[\w.+ -]{1,100}$/.test(s) && s !== '.' && s !== '..';

function createDownloader(fetchImpl) {
  async function get(url, signal) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !HOSTS.has(u.hostname)) throw new Error('Посторонний адрес в списке файлов: ' + u.hostname);
    let last;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetchImpl(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(120000)].filter(Boolean)) });
        if (!r.ok) throw new Error('сервер ответил ' + r.status);
        return Buffer.from(await r.arrayBuffer());
      } catch (e) {
        if (signal && signal.aborted) throw new Error('Отменено');
        last = e;
      }
    }
    throw new Error('Не удалось скачать файл. Проверьте интернет. (' + u.hostname + ': ' + last.message + ')');
  }
  const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');

  /* файл не скачивается повторно, если уже лежит на диске и совпадает */
  async function file(url, dest, hash, signal) {
    try {
      const old = await fsp.readFile(dest);
      if (hash ? sha1(old) === hash : old.length > 0) return old;
    } catch {}
    const b = await get(url, signal);
    if (hash && sha1(b) !== hash) throw new Error('Файл скачался с ошибкой: ' + path.basename(dest));
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    const tmp = dest + '.' + crypto.randomBytes(4).toString('hex') + '.part';
    await fsp.writeFile(tmp, b);
    await fsp.rename(tmp, dest);
    return b;
  }

  function within(root, rel) {
    const p = path.resolve(root, rel);
    if (!p.startsWith(path.resolve(root) + path.sep)) throw new Error('Неверный путь в списке файлов');
    return p;
  }

  let cache = null;
  async function versions() {
    if (!cache || Date.now() - cache.at > 600000) { const m = JSON.parse(await get(MANIFEST)); cache = { at: Date.now(), list: m.versions, latest: m.latest || {} }; }
    return cache.list;
  }
  /* свежие данные для Ember: последние версии Minecraft и нужная им Java (из официального манифеста Mojang) */
  let factsCache = null;
  async function facts() {
    if (factsCache && Date.now() - factsCache.at < 3600e3) return factsCache.data;
    const list = await versions(), latest = cache.latest || {}, out = { release: latest.release || '', snapshot: latest.snapshot || '', javaRelease: 0, javaSnapshot: 0 };
    for (const [id, key] of [[out.release, 'javaRelease'], [out.snapshot, 'javaSnapshot']]) {
      const e = list.find(v => v.id === id);
      if (!e?.url) continue;
      try { out[key] = Number(JSON.parse(await get(e.url)).javaVersion?.majorVersion) || 0; } catch {}
    }
    factsCache = { at: Date.now(), data: out };
    return out;
  }

  function allowed(lib) {
    if (!lib.rules) return true;
    let ok = false;
    for (const r of lib.rules) {
      if (r.features) continue;
      if (r.os && ((r.os.name && r.os.name !== OS) || (r.os.arch === 'x86' && process.arch !== 'ia32'))) continue;
      ok = r.action === 'allow';
    }
    return ok;
  }

  async function pool(job, tasks, signal, workers = 8) {
    job.done = 0; job.total = tasks.length;
    let next = 0, failed = null;
    await Promise.all(Array.from({ length: Math.min(workers, Math.max(1, tasks.length)) }, async () => {
      while (!failed && next < tasks.length) {
        const t = tasks[next++];
        try { job.bytes += (await file(t.url, t.dest, t.sha1, signal)).length; job.done++; } catch (e) { failed = failed || e; }
      }
    }));
    if (failed) throw failed;
    if (signal.aborted) throw new Error('Отменено');
  }

  /* возвращает id версии, который нужно указать в профиле лаунчера */
  async function install(gameDir, version, loader, job, signal, { ensureJava } = {}) {
    job.stage = 'Получаю список файлов';
    const entry = (await versions()).find(v => v.id === version);
    if (!entry || !safeId(version)) throw new Error('Такой версии нет в списке Mojang');
    const vdir = path.join(gameDir, 'versions', version);
    const meta = JSON.parse(await file(entry.url, path.join(vdir, version + '.json'), entry.sha1, signal));
    job.stage = 'Скачиваю игру';
    const client = meta.downloads && meta.downloads.client;
    if (!client) throw new Error('У этой версии нет файла игры');
    await pool(job, [{ url: client.url, sha1: client.sha1, dest: path.join(vdir, version + '.jar') }], signal);

    job.stage = 'Скачиваю библиотеки';
    const libDir = path.join(gameDir, 'libraries'), libs = new Map();
    for (const l of (meta.libraries || []).filter(allowed)) {
      const d = l.downloads || {}, native = l.natives && l.natives[OS] && d.classifiers && d.classifiers[l.natives[OS].replace('${arch}', '64')];
      for (const a of [d.artifact, native]) if (a && a.url && a.path) libs.set(a.path, { url: a.url, sha1: a.sha1, dest: within(libDir, a.path) });
    }
    await pool(job, [...libs.values()], signal);

    if (meta.assetIndex) {
      job.stage = 'Скачиваю ресурсы (звуки, языки)';
      if (!safeId(meta.assetIndex.id)) throw new Error('Неверный список ресурсов');
      const index = JSON.parse(await file(meta.assetIndex.url, path.join(gameDir, 'assets', 'indexes', meta.assetIndex.id + '.json'), meta.assetIndex.sha1, signal));
      const objects = new Map();
      for (const o of Object.values(index.objects || {})) {
        if (!/^[0-9a-f]{40}$/.test(o.hash)) throw new Error('Неверный список ресурсов');
        const rel = o.hash.slice(0, 2) + '/' + o.hash;
        objects.set(o.hash, { url: 'https://resources.download.minecraft.net/' + rel, sha1: o.hash, dest: path.join(gameDir, 'assets', 'objects', rel) });
      }
      await pool(job, [...objects.values()], signal, 16); /* ресурсы: тысячи мелких файлов, больше потоков заметно быстрее */
    }
    /* Java скачивается здесь же, а не при первом запуске игры; ошибка не ломает сборку, запуск повторит попытку */
    const javaStep = async () => {
      if (!ensureJava) return;
      job.stage = 'Скачиваю Java'; job.done = 0; job.total = 0;
      try { await ensureJava(meta); } catch (e) { if (signal.aborted) throw e; }
    };
    if (loader !== 'fabric') { await javaStep(); return { versionId: version }; }

    job.stage = 'Устанавливаю Fabric';
    const base = 'https://meta.fabricmc.net/v2/versions/loader/' + encodeURIComponent(version);
    const loaders = JSON.parse(await get(base, signal));
    const best = loaders.find(x => x.loader.stable) || loaders[0];
    if (!best) throw new Error('Fabric не поддерживает версию ' + version);
    const raw = await get(`${base}/${encodeURIComponent(best.loader.version)}/profile/json`, signal);
    const prof = JSON.parse(raw);
    if (!safeId(prof.id)) throw new Error('Fabric прислал неверный профиль');
    const tasks = (prof.libraries || []).map(l => {
      const [g, a, v, c] = String(l.name).split(':');
      if (![g, a, v].every(safeId) || (c && !safeId(c))) throw new Error('Fabric прислал неверную библиотеку');
      const rel = `${g.replace(/\./g, '/')}/${a}/${v}/${a}-${v}${c ? '-' + c : ''}.jar`;
      return { url: (l.url || 'https://libraries.minecraft.net/').replace(/\/?$/, '/') + rel, sha1: l.sha1, dest: within(libDir, rel) };
    });
    await pool(job, tasks, signal);
    const fdir = path.join(gameDir, 'versions', prof.id);
    await fsp.mkdir(fdir, { recursive: true });
    await fsp.writeFile(path.join(fdir, prof.id + '.json'), raw);
    /* пустой jar, как у официального установщика Fabric */
    if (!fs.existsSync(path.join(fdir, prof.id + '.jar'))) await fsp.writeFile(path.join(fdir, prof.id + '.jar'), '');
    await javaStep();
    return { versionId: prof.id, loaderVersion: best.loader.version };
  }
  return { versions, install, facts };
}

module.exports = { createDownloader, safeId };
