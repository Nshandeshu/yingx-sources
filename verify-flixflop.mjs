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
vm.runInContext(fs.readFileSync(new URL('./flixflop.js', import.meta.url), 'utf8').replace('export default {', 'globalThis.source = {'), context);
const s = context.source;
s.init();
for (const type of s.home().class) {
  const result = s.category(type.type_id, 1);
  assert.ok(result.list.length);
  console.log('PASS category:', type.type_name, result.list.length);
}
assert.ok(s.homeVod().list.length);
const first = s.category('151438147786375168', 1), second = s.category('151438147786375168', 2);
assert.equal(second.page, 2);
assert.notEqual(first.list[0].vod_id, second.list[0].vod_id);
const result = s.search('晴雅集', false, 1);
assert.ok(result.list.some(v => v.vod_id === '151461626313179747'));
assert.equal(s.search('晴雅集', false, 2).list.length, 0);
console.log('PASS home, pagination and Chinese search');
const detail = s.detail('151461626313179747').list[0];
assert.equal(detail.vod_name, '晴雅集');
assert.equal(detail.vod_play_from.split('$$$').length, 3);
const address = detail.vod_play_url.split('$$$')[0].split('#')[0].split('$')[1];
const play = s.play('', address);
assert.equal(play.parse, 0);
let manifest = req(play.url, { headers: play.header });
assert.equal(manifest.code, 200);
assert.ok(manifest.content.startsWith('#EXTM3U'));
let mediaURL = play.url;
if (manifest.content.includes('#EXT-X-STREAM-INF')) {
  mediaURL = new URL(manifest.content.split(/\r?\n/).find(x => x && !x.startsWith('#')), mediaURL).href;
  manifest = req(mediaURL, { headers: play.header });
  assert.equal(manifest.code, 200);
}
assert.ok(manifest.content.includes('#EXTINF'));
console.log('PASS detail, three lines, episode resolve and HLS media playlist');
assert.throws(() => s.play('', '../x/0'));
assert.throws(() => s.detail('../x'));
const config = JSON.parse(fs.readFileSync(new URL('./tvbox.json', import.meta.url), 'utf8'));
assert.ok(config.sites.some(x => x.key === 'jinpai'));
assert.ok(config.sites.some(x => x.key === 'flixflop'));
console.log('PASS invalid IDs and combined subscription');
