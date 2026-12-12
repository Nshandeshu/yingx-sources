import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function req(url, options = {}) {
  const p = spawnSync('python3', ['-c', `
import sys,json,urllib.request,urllib.error
d=json.load(sys.stdin)
try:
 with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
  print(json.dumps({'code':r.status,'content':r.read().decode()}))
except urllib.error.HTTPError as e:
 print(json.dumps({'code':e.code,'content':''}))
`], { input: JSON.stringify({ url, headers: options.headers || {} }), encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(p.status, 0, p.stderr);
  return JSON.parse(p.stdout);
}
const context = vm.createContext({ req });
vm.runInContext(fs.readFileSync(new URL('./freeok.js', import.meta.url), 'utf8').replace('export default {', 'globalThis.source = {'), context);
const s = context.source;
s.init();
const shareCases = [['156851', '交锋', 'tvs'], ['112620', '光阴之外', 'cine'], ['112362', '神墓年番', 'hot']];
const shareTokens = shareCases.map(([id, title, domain]) => {
  const detail = s.detail(id).list[0];
  assert.equal(detail.vod_name, title);
  const token = detail.vod_play_url.split('$$$')[0].split('#')[0].split('$')[1];
  assert.ok(s.play('', token).url.startsWith('https://vip.dytt-' + domain + '.com/'));
  console.log('PASS previously omitted share domain:', domain, title);
  return token;
});
const firstPages = [];
for (const t of s.home().class) {
  const p = s.category(t.type_id, 1);
  assert.ok(p.list.length);
  assert.ok(p.list.every(x => x.vod_name && /^https?:/.test(x.vod_pic)));
  firstPages.push(p);
  console.log('PASS category:', t.type_name, p.list.length);
}
const secondPage = s.category('1', 2);
assert.ok(secondPage.list.length);
assert.notEqual(secondPage.list[0].vod_id, firstPages[0].list[0].vod_id);
assert.ok(s.homeVod().list.length);
const search = s.search('谋杀大小姐', false, 1);
assert.ok(search.list.some(x => x.vod_id === '84058'));
const searchFirst = s.search('凡人', false, 1), searchSecond = s.search('凡人', false, 2);
assert.ok(searchSecond.list.length);
assert.notEqual(searchFirst.list[0].vod_id, searchSecond.list[0].vod_id);
console.log('PASS home, pagination and Chinese search');
const movie = s.detail('84058').list[0];
assert.ok(movie.vod_actor.includes('黎心韵'));
assert.ok(movie.vod_content.includes('千金'));
assert.ok(movie.vod_play_from.includes('qinghe'));
const anime = s.detail('112753').list[0];
assert.ok(anime.vod_play_url.startsWith('第01集$'));
assert.ok(anime.vod_play_url.split('#').length > 100);
console.log('PASS movie metadata, backup lines and anime episodes');
const tokens = [movie.vod_play_url.split('$$$')[0].split('#')[0].split('$')[1], anime.vod_play_url.split('$$$')[0].split('#')[0].split('$')[1], ...shareTokens];
for (const token of tokens) {
  const play = s.play('', token);
  assert.equal(play.parse, 0);
  let url = play.url;
  let manifest = req(url, { headers: play.header });
  assert.equal(manifest.code, 200);
  assert.ok(manifest.content.startsWith('#EXTM3U'));
  if (manifest.content.includes('#EXT-X-STREAM-INF')) {
    url = new URL(manifest.content.split(/\r?\n/).find(x => x && !x.startsWith('#')), url).href;
    manifest = req(url, { headers: play.header });
    assert.equal(manifest.code, 200);
  }
  assert.ok(manifest.content.includes('#EXTINF'));
  const segment = new URL(manifest.content.split(/\r?\n/).find(x => x && !x.startsWith('#')), url).href;
  const probe = spawnSync('python3', ['-c', `
import sys,json,urllib.request
d=json.load(sys.stdin)
with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
 print(json.dumps({'status':r.status,'bytes':len(r.read(1024))}))
`], { input: JSON.stringify({ url: segment, headers: play.header }), encoding: 'utf8', timeout: 30000 });
  assert.equal(probe.status, 0, probe.stderr);
  assert.ok(JSON.parse(probe.stdout).bytes > 0);
  console.log('PASS resolve, HLS and first segment:', token);
}
assert.throws(() => s.detail('162352'), /qinghe/);
assert.throws(() => s.detail('../x'));
assert.throws(() => s.play('', '/vodplay/../../x'));
console.log('PASS unsupported movie and invalid identifiers');
const config = JSON.parse(fs.readFileSync(new URL('./tvbox.json', import.meta.url), 'utf8'));
assert.ok(['jinpai', 'flixflop', 'dandanzan', 'freeok'].every(key => config.sites.some(s => s.key === key)));
console.log('PASS four-source subscription');
