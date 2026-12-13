import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {HostSession} from '../../tvbox-silicon/Tools/yingxia-cli/src/session.mjs';
import {createAppleCaller} from '../../tvbox-silicon/Tools/yingxia-cli/src/device/apple.mjs';
const server = http.createServer((req,res)=>{
  if (req.url !== '/bili.js') return res.writeHead(404).end();
  res.end(fs.readFileSync(new URL('./bili.js',import.meta.url)));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
server.unref();
const origin = new URL(`http://127.0.0.1:${server.address().port}/tvbox.json`);
const site = JSON.parse(fs.readFileSync(new URL('./tvbox.json',import.meta.url))).sites[0];
for (const device of process.argv.length > 2 ? process.argv.slice(2) : ['mac']) {
  const open = async()=>device==='mac'?new HostSession({site,origin}):createAppleCaller({site,origin,device});
  let host=await open();
  const call=async params=>(await host.call(params)).result;
  const category=async t=>(await call({t,pg:'1'})).list;
  const read=async list=>(await call({ids:list[0].vod_id})).list[0].vod_content;
  const next=list=>list.find(v=>v.vod_name==='下一页').vod_id;
  try {
    const home=await call({});
    assert.ok(home.class.some(v=>v.type_id==='discussions'));
    const bv='BV1rpWjevEip';
    const detail=(await call({ids:bv})).list[0];
    assert.ok(detail.vod_play_url);
    const recent=(await category('discussions'))[0];
    assert.equal(recent.vod_name,detail.vod_name);
    const search=(await call({wd:'评论 '+bv,pg:'1'})).list[0];
    assert.equal(recent.vod_id,search.vod_id);
    const first=await category(recent.vod_id);
    const second=await category(next(first));
    const root=first.find(v=>v.vod_id.startsWith('thread_')&&Number(v.vod_remarks.match(/\d+/)[0])>20);
    const replies=await category(root.vod_id);
    const more=await category(next(replies));
    const newest=await category(first.find(v=>v.vod_name==='切换到最新').vod_id);
    for(const list of [first,second,replies,more,newest]) {
      const text=await read(list);
      console.log(device,list[0].vod_name,text.length);
      assert.ok(text.includes('赞 '));
    }
    assert.notEqual(await read(first),await read(second));
    assert.notEqual(await read(replies),await read(more));
    host.close();host=await open();
    assert.ok((await read(second)).includes('赞 '));
    console.log(device,'reopened page after restart');
  } finally {host.close()}
}
