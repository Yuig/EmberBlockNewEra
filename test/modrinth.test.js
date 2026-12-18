const test = require('node:test');
const assert = require('node:assert/strict');
const { createModrinth, TYPES } = require('../src/modrinth');

test('catalog supports all five Minecraft content types and uses Modrinth datapack facet', async () => {
  assert.deepEqual(TYPES, {
    mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks',
    datapack: 'datapacks', modpack: 'modpacks'
  });
  let requested = '';
  const api = createModrinth(async url => {
    requested = url;
    return { ok: true, json: async () => ({ total_hits: 0, hits: [] }) };
  });
  await api.search({ type: 'datapack', query: 'worldgen', sort: 'relevance', limit: 10, offset: 0, categories: [], version: '1.20.1', loader: 'fabric' });
  const u = new URL(requested);
  const facets = JSON.parse(u.searchParams.get('facets'));
  assert.ok(facets.some(group => group.includes('all_project_types:datapack')));
  assert.ok(facets.some(group => group.includes('versions:1.20.1')));
});
