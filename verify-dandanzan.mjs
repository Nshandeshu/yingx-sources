import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
function req(url, options) {
  const r = spawnSync('python3', ['-c', `
import sys,json,urllib.request,urllib.error
d=json.load(sys.stdin)
try:
 with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
  print(json.dumps({'code':r.status,'content':r.read().decode()}))
except urllib.error.HTTPError as e:
 print(json.dumps({'code':e.code,'content':''}))
`], { input: JSON.stringify({ url, headers: options.headers }), encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
const context = vm.createContext({ req });
vm.runInContext(fs.readFileSync(new URL('./dandanzan.js', import.meta.url), 'utf8').replace('export default {', 'globalThis.source = {'), context);
const s = context.source;
s.init();
for (const type of s.home().class) {
  const result = s.category(type.type_id, 1);
  assert.ok(result.list.length);
  assert.ok(result.list.every(v => v.vod_id.startsWith('/' + type.type_id + '/')));
  console.log('PASS category:', type.type_name, result.list.length);
}
assert.ok(s.homeVod().list.length);
assert.equal(s.category('dianying', 2).list.length, 0);
const search = s.search('晴雅集', false, 1);
assert.ok(search.list.some(v => v.vod_id === '/dianying/20209173.html'));
console.log('PASS home and Chinese search');
const tv = s.detail('/dianshiju/20260568.html').list[0];
assert.ok(tv.vod_play_url.startsWith('第01集$'));
assert.ok(tv.vod_actor);
console.log('PASS TV detail, metadata and ascending episodes');
const movie = s.detail('/dianying/202417253.html').list[0];
const play = s.play('', movie.vod_play_url.split('#')[0].split('$')[1]);
assert.equal(play.parse, 0);
let url = play.url, manifest = req(url, { headers: play.header });
assert.equal(manifest.code, 200);
assert.ok(manifest.content.startsWith('#EXTM3U'));
if (manifest.content.includes('#EXT-X-STREAM-INF')) {
  url = new URL(manifest.content.split(/\r?\n/).find(x => x && !x.startsWith('#')), url).href;
  manifest = req(url, { headers: play.header });
  assert.equal(manifest.code, 200);
}
assert.ok(manifest.content.includes('#EXTINF'));
const segmentURL = new URL(manifest.content.split(/\r?\n/).find(x => x && !x.startsWith('#')), url).href;
const probe = spawnSync('python3', ['-c', `
import sys,json,urllib.request
d=json.load(sys.stdin)
with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
 print(json.dumps({'status':r.status,'bytes':len(r.read(1024))}))
`], { input: JSON.stringify({ url: segmentURL, headers: play.header }), encoding: 'utf8', timeout: 30000 });
assert.equal(probe.status, 0, probe.stderr);
assert.ok(JSON.parse(probe.stdout).bytes > 0);
console.log('PASS movie resolve, HLS manifest and first segment');
assert.throws(() => s.detail('/../x'));
assert.throws(() => s.play('', '/dianying/202417253.html|../../x'));
const config = JSON.parse(fs.readFileSync(new URL('./tvbox.json', import.meta.url), 'utf8'));
assert.ok(['jinpai', 'flixflop', 'dandanzan'].every(key => config.sites.some(s => s.key === key)));
console.log('PASS invalid identifiers and existing subscription sources');
