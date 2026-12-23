/* поиск и установка проектов с Modrinth по их открытому API */
const crypto = require('crypto');
const API = 'https://api.modrinth.com/v2';
const UA = { 'User-Agent': 'EmberblockLauncher/0.3 (https://t.me/EmberblockOfficial)' };
const TYPES = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks', datapack: 'datapacks', modpack: 'modpacks' };
const SORTS = ['relevance', 'downloads', 'follows', 'newest', 'updated'];

function createModrinth(fetchImpl) {
  async function request(url) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !['api.modrinth.com', 'cdn.modrinth.com'].includes(u.hostname)) throw new Error('Посторонний адрес: ' + u.hostname);
    let r;
    try { r = await fetchImpl(url, { headers: UA, signal: AbortSignal.timeout(120000) }); } catch { throw new Error('Не удалось связаться с Modrinth. Проверьте интернет.'); }
    if (!r.ok) throw new Error(r.status === 429 ? 'Modrinth просит подождать минуту: слишком много запросов' : 'Modrinth ответил ' + r.status);
    return r;
  }
  const json = async url => (await request(url)).json();
  const q = v => encodeURIComponent(JSON.stringify(v));

  async function search({ type, query, sort, limit, offset, categories, version, loader }) {
    if (!Object.hasOwn(TYPES, type)) throw new Error('Неизвестный раздел');
    const facetName = type === 'datapack' ? 'all_project_types' : 'project_type';
    const facets = [[facetName + ':' + type]];
    facets.push(['versions:' + version]);
    if (type === 'mod') facets.push(['categories:' + loader]);
    for (const c of categories) if (/^[a-z-]{1,30}$/.test(c)) facets.push(['categories:' + c]);
    const size = [10, 20, 50].includes(limit) ? limit : 10;
    const r = await json(`${API}/search?query=${encodeURIComponent(String(query).slice(0, 100))}&index=${SORTS.includes(sort) ? sort : 'relevance'}&limit=${size}&offset=${Math.max(0, offset | 0)}&facets=${q(facets)}`);
    return { total: r.total_hits || 0, limit: size, hits: (r.hits || []).map(h => ({ id: h.project_id, slug: h.slug, title: h.title, description: h.description, author: h.author,
      downloads: h.downloads, follows: h.follows, icon: /^https:\/\/cdn\.modrinth\.com\//.test(h.icon_url) ? h.icon_url : '', tags: (h.display_categories || h.categories || []).slice(0, 4) })) };
  }

  /* самая свежая подходящая версия проекта; релизы важнее бет */
  async function latest(project, type, version, loader) {
    if (!/^[\w-]{1,64}$/.test(project)) throw new Error('Неверный проект');
    let url = `${API}/project/${project}/version`;
    url += `?game_versions=${q([version])}`;
    if (type === 'mod') url += `&loaders=${q([loader])}`;
    const all = await json(url);
    return all.find(v => v.version_type === 'release') || all[0] || null;
  }
  const info = async id => { if (!/^[\w-]{1,64}$/.test(id)) throw new Error('Неверный проект'); return json(`${API}/project/${id}`); };

  async function download(v) {
    const f = v.files.find(x => x.primary) || v.files[0];
    if (!f || !/\.(jar|zip|mrpack)$/i.test(f.filename) || /[/\\:\0]/.test(f.filename)) throw new Error('Неподходящий файл на Modrinth');
    const body = Buffer.from(await (await request(f.url)).arrayBuffer());
    if (!f.hashes?.sha1 || crypto.createHash('sha1').update(body).digest('hex') !== f.hashes.sha1) throw new Error('Файл скачался с ошибкой: ' + f.filename);
    return { name: f.filename, body };
  }
  return { search, latest, info, download };
}
module.exports = { createModrinth, TYPES };
