import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

function req(url, options = {}) {
  const r = spawnSync('python3', ['-c', `
import sys,json,urllib.request,urllib.error
d=json.load(sys.stdin)
try:
 with urllib.request.urlopen(urllib.request.Request(d['url'],headers=d['headers']),timeout=20) as r:
  print(json.dumps({'code':r.status,'content':r.read().decode()}))
except urllib.error.HTTPError as e:
 print(json.dumps({'code':e.code,'content':''}))
`], { input: JSON.stringify({ url, headers: options.headers || {} }), encoding:'utf8', timeout:30000, maxBuffer:8*1024*1024 });
  assert.equal(r.status,0,r.stderr);
  return JSON.parse(r.stdout);
}
const context = vm.createContext({ req });
vm.runInContext(fs.readFileSync(new URL('./bilibili.js', import.meta.url),'utf8').replace('export default {','globalThis.source = {'),context);
const s = context.source;
for (const text of ['', 'abc', '中文科普 😀', 'a'.repeat(120)]) assert.equal(vm.runInContext('md5('+JSON.stringify(text)+')', context),crypto.createHash('md5').update(text).digest('hex'));
console.log('PASS self-contained MD5 against Node crypto');
const fixture = vm.createContext({ req() { return { code:200,content:JSON.stringify({ code:0,data:{ bvid:'BV1234567890',aid:1,title:'分P和合集',pages:[{cid:11,page:1,part:'第一部分'},{cid:12,page:2,part:'第二部分'}],ugc_season:{title:'演示合集',sections:[{episodes:[{aid:1,cid:11,title:'第一集'},{aid:2,pages:[{cid:21}],title:'第二集'}]}]} } }) }; } });
vm.runInContext(fs.readFileSync(new URL('./bilibili.js',import.meta.url),'utf8').replace('export default {','globalThis.source = {'),fixture);
const grouped = fixture.source.detail('BV1234567890').list[0];
assert.equal(grouped.vod_play_url,'第一部分$1_11#第二部分$1_12$$$第一集$1_11#第二集$2_21');
assert.ok(grouped.vod_play_from.includes('演示合集'));
console.log('PASS multipart and collection grouping fixture');
s.init();
let first;
for (const t of s.home().class) {
  const page = s.category(t.type_id,1);
  assert.ok(page.list.length, t.type_name);
  assert.ok(page.list.every(v => (/^BV/.test(v.vod_id) || v.vod_tag==='folder' && /^comments_BV/.test(v.vod_id)) && v.vod_name && /^https:/.test(v.vod_pic)));
  if (t.type_id === 'popular') first = page;
  console.log('PASS category:',t.type_name,page.list.length);
}
const second = s.category('popular',2);
assert.ok(second.list.length);
assert.notDeepEqual(Array.from(first.list,v=>v.vod_id),Array.from(second.list,v=>v.vod_id));
assert.ok(s.homeVod().list.length);
const search = s.search('科普',false,1), search2 = s.search('科普',false,2);
assert.ok(search.list.length && search2.list.length);
assert.notDeepEqual(Array.from(search.list,v=>v.vod_id),Array.from(search2.list,v=>v.vod_id));
assert.ok(search.pagecount > 1);
assert.equal(s.search('',false,1).list.length,0);
console.log('PASS home, popular pagination and signed Chinese search pagination');
const details = [s.detail(first.list[0].vod_id).list[0]];
const multiSearch = s.search('Python 零基础 全集',false,1);
for (const item of multiSearch.list.filter(v=>/^BV/.test(v.vod_id)).slice(0,6)) {
  const detail = s.detail(item.vod_id).list[0];
  if (detail.vod_play_url.split('$$$')[0].split('#').length > 1) { details.push(detail); break; }
}
assert.equal(details.length,2,'No multipart example found');
console.log('PASS detail and multipart episodes:',details.map(d=>d.vod_name));
for (const detail of details) {
  const token = detail.vod_play_url.split('$$$')[0].split('#')[0].split('$')[1];
  const play = s.play('',token);
  assert.equal(play.parse,0);
  assert.ok(play.dash.video.length && play.dash.audio.length);
  assert.ok(play.duration > 0);
  const tracks = [play.dash.video[0],play.dash.audio[0]];
  for (const track of tracks) {
    assert.ok(/^\d+-\d+$/.test(track.initialization));
    assert.ok(/^\d+-\d+$/.test(track.indexRange));
  }
  const probe = spawnSync('python3',['-c',`
import sys,json,urllib.request,concurrent.futures
d=json.load(sys.stdin)
def probe(track):
 failures=[]
 for url in track['urls']:
  try:
   h=dict(d['headers']);h['Range']='bytes='+track['initialization']
   with urllib.request.urlopen(urllib.request.Request(url,headers=h),timeout=12) as r:
    b=r.read(4096)
    if r.status in (200,206) and b'ftyp' in b[:64]:return {'status':r.status,'bytes':len(b),'ftyp':True}
    failures.append(str(r.status))
  except Exception as e:failures.append(str(e))
 raise Exception(str(failures))
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:print(json.dumps(list(ex.map(probe,d['tracks']))))
`],{input:JSON.stringify({tracks,headers:play.header}),encoding:'utf8',timeout:90000});
  assert.equal(probe.status,0,probe.stderr);
  assert.ok(JSON.parse(probe.stdout).every(t=>t.ftyp && t.bytes>0));
  console.log('PASS DASH video and audio initialization bytes:',detail.vod_id,tracks[0].label);
}
assert.throws(()=>s.detail('../x'),/BV/);
assert.throws(()=>s.play('','1_2_3'),/编号/);
const config = JSON.parse(fs.readFileSync(new URL('./tvbox.json',import.meta.url),'utf8'));
assert.ok(config.sites.some(v=>v.key === 'bilibili' && v.type === 3));
console.log('PASS invalid identifiers and bilibili subscription');
