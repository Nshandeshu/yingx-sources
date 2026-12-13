import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

// Match Yingx's SourceCreditsRow contract: [a=cr:{id,name}/] opens category(id).
const requested=[];
const context=vm.createContext({req(url,options) {
  requested.push(url);
  let data;
  const reply={rpid:101,rcount:25,member:{uname:'reader'},content:{message:'A full comment\nwith another line'}};
  if (url.includes('/reply/')) {
    assert.equal(options.headers.Cookie,'');
    assert.equal(options.cookies,false,'comment requests must disable the runtime cookie store');
    if (url.includes('/reply/reply')) data={replies:[{...reply,rcount:0,root:101}],page:{count:25}};
    else data={replies:[{...reply,rpid:url.includes('next=7')?102:101}],cursor:{next:7,is_end:url.includes('next=7')}};
  } else if (url.includes('/popular') || url.includes('/ranking')) data={list:[{bvid:'BV1234567890',title:'Video',pic:'https://example.com/p.jpg'}]};
  else if (url.includes('/search/type?')) data={result:[{bvid:'BV1234567890',title:'Video',pic:'https://example.com/p.jpg'}],numPages:2,numResults:2,pagesize:1};
  else if (url.includes('/view?')) data={aid:1,bvid:'BV1234567890',title:'Video',pages:[{cid:11,part:'P1'},{cid:12,part:'P2'}]};
  else if (url.includes('/playurl')) data={format:'mp4',durl:[{url:'https://example.com/video.mp4'}],timelength:12000};
  else if (url.includes('/spi')) data={b_3:'guest'};
  else if (url.includes('/nav')) data={wbi_img:{img_url:'https://example.com/'+ 'a'.repeat(32)+'.png',sub_url:'https://example.com/'+ 'b'.repeat(32)+'.png'}};
  else throw new Error(url);
  return {code:200,content:JSON.stringify({code:0,data})};
}});
const path=process.argv[2] || new URL('./bilibili.js',import.meta.url);
vm.runInContext(fs.readFileSync(path,'utf8').replace('export default {','globalThis.source = {'),context);
const s=context.source;
s.init({cookie:'buvid3=not-for-comments'});
const home=s.homeVod();
assert.equal(home.list.length,1,'each video must occupy only one list card');
assert.equal(home.list[0].vod_id,'BV1234567890');
assert.ok(!home.list.some(v=>v.vod_tag==='folder'),'no standalone comment cards in video lists');
const detail=s.detail(home.list[0].vod_id).list[0];
const links=field=>Array.from(String(field || '').matchAll(/\[a=cr:(\{.*?\})\/\](.*?)\[\/a\]/g),m=>JSON.parse(m[1]));
const entries=links(detail.vod_director);
assert.equal(entries.length,2,'video details need directly clickable comment links');
assert.equal(entries[0].id,'comments_BV1234567890_3');
assert.equal(entries[1].id,'comments_BV1234567890_2');
assert.equal(detail.vod_play_url,'P1$1_11#P2$1_12');
const first=s.category(entries[0].id,1);
assert.equal(first.pagecount,2);
assert.ok(first.list.some(v=>v.vod_tag==='folder' && v.vod_id==='comments_BV1234567890_2'));
const second=s.category(entries[0].id,2);
assert.ok(requested.some(url=>url.includes('&next=7')),'follow server cursor, not page number');
assert.equal(second.pagecount,2);
const text=first.list.find(v=>v.vod_id.startsWith('comment_'));
const full=s.detail(text.vod_id).list[0];
assert.ok(full.vod_content.includes('with another line'));
assert.equal(links(full.vod_director)[0].id,'replies_1_101','comment details need a replies link');
const replies=first.list.find(v=>v.vod_tag==='folder' && v.vod_id.startsWith('replies_'));
assert.ok(replies,'missing visible replies folder');
assert.ok(s.category(replies.vod_id,2).list[0].vod_name.includes('A full comment'));
const ranking=s.category('0',1);
assert.equal(ranking.total,1);
assert.equal(ranking.list.length,1);
const search=s.search('Video',false,1);
assert.equal(search.list.length,1,'search must also contain one card per video');
assert.equal(search.list[0].vod_id,'BV1234567890');
for (const cid of ['11','12']) {
  const p=s.play('','1_'+cid);
  assert.equal(new URL(p.danmaku).searchParams.get('oid'),cid);
  assert.equal(new URL(p.danmaku).pathname,'/x/v2/dm/web/seg.so');
}
console.log('PASS single video cards, detail comment/reply links, full text, server cursors, ranking pagination, per-part MP4 danmaku');
