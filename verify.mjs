// 用系统 Python 的 HTTPS 请求模拟影匣同步 req，直接运行实际源脚本。
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

function req(url, options = {}) {
  const run = spawnSync('python3', ['-c', `
import sys,json,urllib.request,urllib.error
d=json.load(sys.stdin)
try:
 with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
  body=r.read(8*1024*1024)
  print(json.dumps({'code':r.status,'content':body.decode('utf-8','replace')}))
except urllib.error.HTTPError as e:
 print(json.dumps({'code':e.code,'content':e.read(2000).decode('utf-8','replace')}))
`], { input: JSON.stringify({ url, headers: options.headers || {} }), encoding: 'utf8', timeout: 30000, maxBuffer: 12 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(run.stderr || run.error?.message || 'HTTP helper failed');
  return JSON.parse(run.stdout);
}
const context = vm.createContext({ req });
const source = fs.readFileSync(new URL('./jinpai.js', import.meta.url), 'utf8');
vm.runInContext(source.replace('export default {', 'globalThis.source = {'), context);
for (const text of ['', 'abc', '凡人修仙传', 'a'.repeat(1000)]) {
  for (const [algorithm, md5] of [['md5', true], ['sha1', false]]) {
    context.input = text;
    assert.equal(vm.runInContext(`digest(input, ${md5})`, context), createHash(algorithm).update(text).digest('hex'));
  }
}
console.log('PASS: MD5 / SHA-1 match Node crypto, including Chinese and multiple blocks');
const s = context.source;
s.init();
assert.equal(s.home().class.length, 5);
const first = s.homeVod();
assert.ok(first.list.length);
console.log('PASS: home recommendations:', first.list.length);
for (const type of ['1', '2', '3', '4', '88']) {
  const result = s.category(type, 1);
  assert.ok(result.list.length);
  console.log('PASS: category', type, 'items', result.list.length, 'pages', result.pagecount);
}
const second = s.category('4', 2);
assert.equal(second.page, 2);
assert.ok(second.list.length);
const search = s.search('凡人', false, 1);
assert.ok(search.list.some(v => v.vod_id === '59933'));
console.log('PASS: Chinese search and category page 2');
const detail = s.detail('59933').list[0];
const episodes = detail.vod_play_url.split('#');
assert.ok(episodes.length > 100);
console.log('PASS: detail episodes:', episodes.length);
const play = s.play('金牌影院', episodes[0].split('$')[1]);
assert.equal(play.parse, 0);
const manifest = req(play.url, { headers: play.header });
assert.equal(manifest.code, 200);
assert.ok(manifest.content.startsWith('#EXTM3U'));
const mediaLine = manifest.content.split(/\r?\n/).find(line => line && !line.startsWith('#'));
const segment = new URL(mediaLine, play.url).href;
const probe = spawnSync('python3', ['-c', `
import sys,json,urllib.request
d=json.load(sys.stdin)
with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
 b=r.read(1024)
 print(json.dumps({'status':r.status,'bytes':len(b),'firstByte':b[0]}))
`], { input: JSON.stringify({ url: segment, headers: play.header }), encoding: 'utf8', timeout: 30000 });
assert.equal(probe.status, 0, probe.stderr);
const bytes = JSON.parse(probe.stdout);
assert.equal(bytes.status, 200);
assert.ok(bytes.bytes > 0);
console.log('PASS: fresh HLS manifest and first media segment:', bytes.bytes, 'bytes read');
assert.throws(() => s.play('', '59933/1229177/extra'));
assert.throws(() => s.detail('../x'));
JSON.parse(fs.readFileSync(new URL('./tvbox.json', import.meta.url), 'utf8'));
console.log('PASS: invalid IDs rejected; subscription JSON parses');
