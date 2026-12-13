import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function req(url, options = {}) {
  if (/\/x\/v2\/reply\//.test(url)) {
    assert.ok(!options.headers?.Cookie,'comments must omit cookies');
    assert.equal(options.cookies,false,'comments must disable the runtime cookie store');
  }
  const args=['--silent','--show-error','--fail','--max-time','18','--retry','1'];
  for (const [key,value] of Object.entries(options.headers || {})) args.push('-H',key+': '+value);
  args.push(url);
  const p=spawnSync('curl',args,{encoding:'utf8',timeout:45000,maxBuffer:8000000});
  assert.equal(p.status,0,url+'\n'+p.stderr+'\n'+(p.error?.message || ''));
  return {code:200,content:p.stdout};
}
const context = vm.createContext({req});
vm.runInContext(fs.readFileSync(new URL('./bilibili.js',import.meta.url),'utf8').replace('export default {','globalThis.source = {'),context);
const s=context.source;
s.init();
const config=JSON.parse(fs.readFileSync(new URL('./bilibili.json',import.meta.url),'utf8'));
assert.equal(config.sites[0].key,'builtin.bilibili');
assert.equal(config.sites[0].yingxia.builtin,true);
assert.equal(config.sites[0].yingxia.account,undefined);
const main=JSON.parse(fs.readFileSync(new URL('./tvbox.json',import.meta.url),'utf8'));
assert.deepEqual(main.sites.find(v=>v.key==='builtin.bilibili'),config.sites[0]);
console.log('PASS native Bilibili identity, in-process runtime, no account injection');
const headers={'User-Agent':'Mozilla/5.0',Referer:'https://www.bilibili.com/'};
function api(path) { const r=JSON.parse(req('https://api.bilibili.com'+path,{headers,...(path.startsWith('/x/v2/reply/')?{cookies:false}:{})}).content);assert.equal(r.code,0,r.message);return r.data; }
const view=api('/x/web-interface/view?bvid=BV1rpWjevEip');
const path='/x/v2/reply/main?type=1&oid='+view.aid+'&mode=3&ps=20';
const first=api(path),second=api(path+'&next='+first.cursor.next);
assert.ok(first.replies.length && second.replies.length);
assert.notEqual(first.replies[0].rpid,second.replies[0].rpid);
assert.ok(!first.cursor.is_end);
const root=first.replies.find(r=>r.rcount>20);
assert.ok(root);
const children=api('/x/v2/reply/reply?type=1&oid='+view.aid+'&root='+root.rpid+'&pn=2&ps=20');
assert.ok(children.replies.length);
assert.equal(children.page.num,2);
console.log('PASS anonymous main comment pages and child reply page 2:',first.replies.length,second.replies.length,children.replies.length);
s.init({cookie:'buvid3=do-not-send-to-comments'});
const visible=s.homeVod().list;
assert.ok(visible.length && visible.every(v=>/^BV/.test(v.vod_id)),'home must contain video cards only');
const integrated=s.detail('BV1rpWjevEip').list[0];
assert.ok(integrated.vod_director.includes('comments_BV1rpWjevEip_3'),'detail must expose a comment link');
assert.ok(integrated.vod_content.includes('【评论预览 · 最热】'));
assert.ok(!integrated.vod_content.includes('评论暂未加载'),'live detail preview must load');
const mainComments=s.category('comments_BV1rpWjevEip_3',1);
const moreComments=s.category('comments_BV1rpWjevEip_3',2);
assert.ok(mainComments.pagecount>1);
assert.notEqual(mainComments.list.find(v=>v.vod_id.startsWith('comment_')).vod_id,moreComments.list.find(v=>v.vod_id.startsWith('comment_')).vod_id);
const comment=mainComments.list.find(v=>v.vod_tag_ids && JSON.parse(decodeURIComponent(v.vod_id.slice(8))).count>20);
assert.ok(comment);
const fullComment=s.detail(comment.vod_id).list[0];
assert.ok(fullComment.vod_content.length);
const replyCategory=comment.vod_tag_ids.split(':')[1];
assert.ok(!mainComments.list.some(v=>v.vod_tag==='folder' && v.vod_id===replyCategory),'replies must not duplicate the main card');
assert.ok(fullComment.vod_director.includes(replyCategory),'replies remain reachable from full comment');
assert.equal(mainComments.style.ratio,2);
const replyPage=s.category(replyCategory,2);
assert.ok(replyPage.list.length);
console.log('PASS source comment navigation, full text and child page 2 with source Cookie excluded');
s.init();
const ids=['BV1rpWjevEip','BV1RoCLzhEJT','BV1gACxzJE6T'];
let hd=0;
for (const id of ids) {
  const detail=s.detail(id).list[0];
  const token=detail.vod_play_url.split('$$$')[0].split('#')[0].split('$')[1];
  const p=s.play('',token);
  const feed=new URL(p.danmaku);
  assert.equal(feed.searchParams.get('oid'),token.split('_')[1]);
  assert.equal(feed.pathname,'/x/v2/dm/web/seg.so');
  if (id===ids[0]) {
    const binary=spawnSync('curl',['--silent','--show-error','--fail','--max-time','20','--compressed','-H','Referer: https://www.bilibili.com/',p.danmaku+'&segment_index=1'],{timeout:25000,maxBuffer:8000000});
    assert.equal(binary.status,0,String(binary.stderr));
    // Decode exactly the fields Yingx's BilibiliDanmaku parser consumes.
    function fields(buf) {
      let at=0;
      function integer() { let n=0n,shift=0n;for(let i=0;i<10;i++){assert.ok(at<buf.length);const b=buf[at++];n|=BigInt(b&127)<<shift;if(!(b&128))return n;shift+=7n;}throw new Error('invalid varint'); }
      const out=[];
      while(at<buf.length) {
        const tag=Number(integer()),wire=tag&7;let value;
        if(wire===0)value=integer();
        else if(wire===2){const len=Number(integer());value=buf.subarray(at,at+len);at+=len;}
        else if(wire===1)at+=8;
        else if(wire===5)at+=4;
        else throw new Error('invalid protobuf wire');
        assert.ok(at<=buf.length);
        out.push([tag>>>3,value]);
      }
      return out;
    }
    const danmaku=fields(binary.stdout).filter(([key,v])=>key===1 && Buffer.isBuffer(v)).map(([,v])=>Object.fromEntries(fields(v))).filter(v=>Number(v[3])>=1 && Number(v[3])<=6 && v[7]?.toString('utf8'));
    assert.ok(danmaku.length,'no renderable timed danmaku');
    assert.ok(danmaku.some(v=>Number(v[2])>=0));
    console.log('PASS real per-part danmaku protobuf:',danmaku.length,'renderable entries');
  }
  const qualities=[...new Set(Array.from(p.dash.video,v=>v.id))];
  assert.ok(qualities.length);
  const fullHD=p.dash.video.find(v=>v.id===80 && Math.max(v.width,v.height)>=1920 && Math.min(v.width,v.height)>=1080);
  assert.ok(fullHD,'missing real 1080P representation for '+id);
  hd++;
  console.log('OBSERVED anonymous video qualities:',id,qualities.join(','));
  const probe=spawnSync('python3',['-c',`
import sys,json,urllib.request,concurrent.futures
d=json.load(sys.stdin)
def probe(track):
 errors=[]
 for url in track['urls']:
  try:
   h=dict(d['headers']);h['Range']='bytes=0-65535'
   with urllib.request.urlopen(urllib.request.Request(url,headers=h),timeout=12) as r:
    b=r.read(65536)
    assert r.status in (200,206)
    assert b'ftyp' in b[:64] and b'moov' in b and b'mdat' in b
    return len(b)
  except Exception as e:errors.append(str(e))
 raise Exception(str(errors))
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:print(json.dumps(list(ex.map(probe,d['tracks']))))
`],{input:JSON.stringify({tracks:[fullHD,p.dash.audio[0]],headers:p.header}),encoding:'utf8',timeout:90000});
  assert.equal(probe.status,0,probe.stderr);
  console.log('PASS 1080P video and audio initialization plus media bytes:',JSON.parse(probe.stdout));
}
console.log('1080P observed:',hd,'/',ids.length,'(only id=80 counts; menu labels do not)');
