// bilibili · yingx source. Public UGC APIs; quality follows the server response.
const API = 'https://api.bilibili.com';
const HEADERS = { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' };
const TYPES = [['popular', '热门'], ['0', '全站榜'], ['1', '动画'], ['3', '音乐'], ['4', '游戏'], ['36', '知识'], ['188', '科技'], ['160', '生活'], ['211', '美食'], ['5', '娱乐']];
const MIXIN = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52];
// beefreely preserves the web player's dm_* fields before changing qn/try_look.
// All four fields are needed for anonymous HD; no browser session is required.
const PLAYER_DEVICE = {
  dm_img_str: 'V2ViR0wgMS4wIChPcGVuR0wgRVMgMi4wIENocm9taXVtKQ',
  dm_cover_img_str: 'V2ViR0wgUmVuZGVyZXJHb29nbGUgSW5jLg',
  dm_img_list: '[]',
  dm_img_inter: '{"ds":[],"wh":[0,0,0],"of":[0,0,0]}'
};
let cookie = '', mixinKey = '', mixinAt = 0;
const commentPages = new Map();
const COMMENT_STYLE = { type: 'rect', ratio: 2 };
// HTMLText strips empty lines and leading spaces. A zero-width spacer survives its plain-text cleanup.
const COMMENT_GAP = '\n\u200b\n';
// A transparent cover removes oversized avatars; the client still reserves a short cover area.
const COMMENT_COVER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
function md5(text) {
  const bytes = [], encoded = encodeURIComponent(text);
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === '%') { bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(encoded.charCodeAt(i));
  }
  const bits = bytes.length * 8;
  bytes.push(128);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push(Math.floor(bits / Math.pow(256, i)) & 255);
  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  const shifts = [7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];
  for (let offset = 0; offset < bytes.length; offset += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) { const p = offset + i * 4; words[i] = bytes[p] | bytes[p+1] << 8 | bytes[p+2] << 16 | bytes[p+3] << 24; }
    let [a,b,c,d] = state;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5*i+1)%16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3*i+5)%16; }
      else { f = c ^ (b | ~d); g = (7*i)%16; }
      const n = (a + f + (Math.floor(Math.abs(Math.sin(i+1))*4294967296)|0) + words[g]) | 0;
      const shift = shifts[Math.floor(i/16)*4+i%4];
      const next = (b + ((n << shift) | (n >>> (32-shift)))) | 0;
      a = d; d = c; c = b; b = next;
    }
    state = state.map((v,i) => (v + [a,b,c,d][i]) | 0);
  }
  return state.map(v => [0,1,2,3].map(i => ((v >>> (i*8)) & 255).toString(16).padStart(2,'0')).join('')).join('');
}
function json(path, anonymous = false, timeout = 15000) {
  const r = globalThis.req(API + path, { headers: { ...HEADERS, ...(anonymous ? { Cookie: '' } : cookie ? { Cookie: cookie } : {}) }, ...(anonymous ? { cookies: false } : {}), timeout });
  if (r.code !== 200 || !r.content) throw new Error('bilibili：请求失败（HTTP ' + r.code + '），请稍后再试');
  let data;
  try { data = JSON.parse(r.content); } catch { throw new Error('bilibili：接口未返回 JSON'); }
  return data;
}
function data(path, anonymous = false, timeout = 15000) {
  const r = json(path, anonymous, timeout);
  if (r.code !== 0 || r.data == null) throw new Error('bilibili：' + (r.message || '接口数据异常') + '（' + r.code + '）');
  if (r.data.v_voucher) throw new Error('bilibili：请求需要网站验证，请稍后再试');
  return r.data;
}
function guest() {
  if (/buvid3=/.test(cookie)) return;
  const d = data('/x/frontend/finger/spi');
  if (!d.b_3) throw new Error('bilibili：未取得游客标识');
  cookie = [cookie, 'buvid3=' + d.b_3, d.b_4 ? 'buvid4=' + encodeURIComponent(d.b_4) : ''].filter(Boolean).join('; ');
}
function wbi(params, anonymous = false) {
  if (!mixinKey || Date.now() - mixinAt > 3600000) {
    const d = json('/x/web-interface/nav', anonymous).data?.wbi_img;
    const name = u => String(u || '').split('/').pop().split('.')[0];
    const raw = name(d?.img_url) + name(d?.sub_url);
    if (raw.length !== 64) throw new Error('bilibili：未取得 WBI 签名参数');
    mixinKey = MIXIN.map(i => raw[i]).join('').slice(0,32);
    mixinAt = Date.now();
  }
  const all = { ...params, wts: Math.floor(Date.now()/1000) };
  const query = Object.keys(all).sort().map(k => encodeURIComponent(k) + '=' + encodeURIComponent(String(all[k]).replace(/[!'()*]/g,''))).join('&');
  return query + '&w_rid=' + md5(query + mixinKey);
}
function searchPage(keyword, page) {
  const params = { search_type: 'video', keyword, page };
  function request(path) {
    const d = data(path, true);
    if (!Array.isArray(d.result)) throw new Error('bilibili：搜索接口未返回结果列表');
    return d;
  }
  try {
    // A visitor cookie can turn an otherwise public search into a v_voucher challenge.
    return request('/x/web-interface/wbi/search/type?' + wbi(params, true));
  } catch {
    // The compatibility endpoint can remain available when WBI search is challenged.
    const query = Object.keys(params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
    return request('/x/web-interface/search/type?' + query);
  }
}
const clean = v => String(v == null ? '' : v).replace(/<[^>]*>/g,'').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim();
const label = v => clean(v).replace(/[$#]/g,' ');
const picture = u => String(u || '').replace(/^\/\//,'https://').replace(/^http:/,'https:');
const pageNumber = pg => Math.max(1, parseInt(pg,10) || 1);
const isBvid = v => /^BV[0-9A-Za-z]{10}$/.test(String(v));
function card(v) { return { vod_id: v.bvid, vod_name: clean(v.title), vod_pic: picture(v.pic), vod_remarks: clean(v.owner?.name || v.author || ''), vod_class: '全部评论,最新评论', vod_tag_ids: '全部评论:comments_'+v.bvid+'_3,最新评论:comments_'+v.bvid+'_2' }; }
function folder(id, name, pic, remarks) { return { vod_id:id,vod_name:name,vod_pic:pic || '',vod_remarks:remarks || '',vod_tag:'folder' }; }
function list(items) {
  return (items || []).filter(v => isBvid(v.bvid) && clean(v.title)).map(card);
}
// Yingx renders TVBox credit links as buttons below a generic video's title.
function categoryLink(id, name) { return '[a=cr:'+JSON.stringify({id,name})+'/]'+name+'[/a]'; }
function uniqueComments(rows) {
  const seen = new Set();
  return rows.filter(r => !seen.has(String(r.rpid)) && seen.add(String(r.rpid)));
}
function commentMeta(r, includeReplies = true) {
  const date = r.ctime ? new Date(r.ctime * 1000).toISOString().slice(0,10) : '';
  return [date, '赞 ' + (Number(r.like)||0), ...(includeReplies && Number(r.rcount)>0 ? [r.rcount + ' 条回复'] : [])].filter(Boolean).join('  ·  ');
}
function commentText(r) {
  return '【' + String(r.member?.uname || '匿名用户') + '】\n' + String(r.content?.message || '') + '\n' + commentMeta(r);
}
function previewThread(r) {
  const replies = uniqueComments(r.replies || []);
  const blocks = [commentText(r)];
  for (const reply of replies) {
    const text = '【' + String(reply.member?.uname || '匿名用户') + '】\n' + String(reply.content?.message || '') + '\n' + commentMeta(reply, false);
    // Prefix every line: ordinary indentation is removed by the app.
    blocks.push(text.split(/\r?\n/).map(line => '│ ' + line).join('\n'));
  }
  if (Number(r.rcount) > replies.length) blocks.push('│ 共 ' + r.rcount + ' 条回复 · 其余见评论全文页的“楼中楼”');
  return blocks.join('\n');
}
function commentPreview(aid) {
  try {
    const d = data('/x/v2/reply/main?type=1&oid='+aid+'&mode=3&ps=20', true, 5000);
    const rows = uniqueComments([...(d.top_replies || []), ...(d.replies || [])]);
    const text = rows.map(previewThread).join(COMMENT_GAP);
    return COMMENT_GAP + '【评论预览 · 最热】' + COMMENT_GAP + (text || '暂无公开评论') + COMMENT_GAP + '继续阅读：标题下方“全部评论 / 最新评论”。\n查看回复：点开目录中的评论，再进入“楼中楼”。';
  } catch {
    // An optional preview must never prevent video details or playback from opening.
    return COMMENT_GAP + '【评论预览 · 最热】' + COMMENT_GAP + '评论暂未加载，可点击标题下方“全部评论 / 最新评论”重试。';
  }
}
function commentCard(r, aid) {
  const text = String(r.content?.message || '');
  const name = String(r.member?.uname || '匿名用户');
  const root = String(r.root || r.rpid);
  const count = Number(r.rcount) || 0;
  const content = commentText(r);
  const payload = { name, content, pic: COMMENT_COVER, aid: String(aid), root, count };
  return { vod_id: 'comment_' + encodeURIComponent(JSON.stringify(payload)), vod_name: name + '：' + text, vod_pic: payload.pic, vod_content: content, vod_remarks: '赞 ' + (Number(r.like)||0) + ' · 回复 ' + count + ' · 点开全文', ...(count ? { vod_class: '楼中楼', vod_tag_ids: '楼中楼:replies_'+aid+'_'+root } : {}) };
}
function comments(tid, pg) {
  const p = pageNumber(pg);
  const main = /^comments_(BV[0-9A-Za-z]{10})_([23])$/.exec(tid);
  const child = /^replies_(\d{1,20})_(\d{1,20})$/.exec(tid);
  if (main) {
    if (!commentPages.has(tid)) {
      if (commentPages.size >= 16) commentPages.delete(commentPages.keys().next().value);
      commentPages.set(tid, { aid:data('/x/web-interface/view?bvid=' + main[1]).aid, cursors:{1:null} });
    }
    const state = commentPages.get(tid), aid = state.aid;
    if (p === 1) state.cursors = {1:null};
    // The API's cursor is not necessarily the next page number.
    if (!(p in state.cursors)) throw new Error('bilibili：请从评论第一页继续加载');
    const cursor = state.cursors[p];
    const d = data('/x/v2/reply/main?type=1&oid='+aid+'&mode='+main[2]+'&ps=20'+(cursor!=null?'&next='+encodeURIComponent(cursor):''), true);
    const rows = [...(p===1 ? d.top_replies || [] : []), ...(d.replies || [])];
    const next = d.cursor?.next;
    const more = !d.cursor?.is_end && rows.length && next!=null && String(next)!==String(cursor);
    if (more) state.cursors[p+1] = next;
    const entries = commentRows(uniqueComments(rows),aid);
    if (p === 1) entries.unshift(folder('comments_'+main[1]+'_'+(main[2]==='3'?'2':'3'),main[2]==='3'?'切换最新评论':'切换热门评论',COMMENT_COVER,'排序 · 网站可能仅开放精选'));
    return { list:entries, style:COMMENT_STYLE, page:p, pagecount:more?p+1:p };
  }
  if (child) {
    const d = data('/x/v2/reply/reply?type=1&oid='+child[1]+'&root='+child[2]+'&pn='+p+'&ps=20', true);
    return { list:commentRows(uniqueComments(d.replies || []),child[1]), style:COMMENT_STYLE, page:p, pagecount:Math.max(1,Math.ceil((Number(d.page?.count)||0)/20)) };
  }
  throw new Error('bilibili：无效评论编号');
}
function commentRows(rows, aid) { return rows.map(r => commentCard(r,aid)); }
function category(tid, pg) {
  if (/^(comments_|replies_)/.test(String(tid))) return comments(String(tid),pg);
  const p = pageNumber(pg);
  if (!TYPES.some(t => t[0] === String(tid))) throw new Error('bilibili：无效分类');
  if (tid === 'popular') {
    const d = data('/x/web-interface/popular?ps=20&pn=' + p);
    return { list: list(d.list), page: p, pagecount: d.no_more || !d.list?.length ? p : p+1 };
  }
  const all = (data('/x/web-interface/ranking/v2?rid=' + tid + '&type=all').list || []).filter(v=>isBvid(v.bvid) && clean(v.title));
  return { list:list(all.slice((p-1)*20,p*20)), page:p, pagecount:Math.max(1,Math.ceil(all.length/20)), total:all.length, limit:20 };
}
function representation(v, labels) {
  const urls = [v.base_url || v.baseUrl, ...(v.backup_url || v.backupUrl || [])].filter(u => /^https?:\/\//.test(u || ''));
  const peer = u => /mcdn\.bilivideo|szbdyd\.com|mountaintoys|:\d{4,5}\//.test(u);
  const base = v.segment_base || v.SegmentBase || {};
  return { id: Number(v.id), label: labels[v.id] || String(v.id), codecs: String(v.codecs || ''), width: Number(v.width)||0, height: Number(v.height)||0, bandwidth: Number(v.bandwidth)||0, frameRate: String(v.frame_rate || v.frameRate || ''), range: 'SDR', urls: [...urls.filter(u => !peer(u)), ...urls.filter(peer)], initialization: String(base.initialization || base.Initialization || ''), indexRange: String(base.index_range || base.indexRange || '') };
}
export default {
  init(ext) {
    let options = ext;
    if (typeof ext === 'string') { try { options = JSON.parse(ext); } catch { options = {}; } }
    cookie = String(options?.cookie || ''); mixinKey = ''; mixinAt = 0;
    commentPages.clear();
  },
  home() { return { class: TYPES.map(([type_id,type_name]) => ({ type_id,type_name })) }; },
  homeVod() { return category('popular',1); },
  category,
  search(query, quick, pg) {
    const p = pageNumber(pg), keyword = String(query || '').trim();
    if (!keyword) return { list: [], page: p, pagecount: p };
    const d = searchPage(keyword, p);
    return { list: list(d.result), page: p, pagecount: Number(d.numPages)||p, total: Number(d.numResults)||0, limit: Number(d.pagesize)||20 };
  },
  detail(value) {
    if (String(value).startsWith('comment_')) {
      const r = JSON.parse(decodeURIComponent(String(value).slice(8)));
      if (!/^\d{1,20}$/.test(r.aid) || !/^\d{1,20}$/.test(r.root)) throw new Error('bilibili：无效评论编号');
      return { list: [{ vod_id:value,vod_name:r.name,vod_pic:r.pic,vod_content:r.content,...(r.count ? { vod_director:categoryLink('replies_'+r.aid+'_'+r.root,'楼中楼'),vod_class:'楼中楼',vod_tag_ids:'楼中楼:replies_'+r.aid+'_'+r.root } : {}) }] };
    }
    if (!isBvid(value)) throw new Error('bilibili：无效 BV 编号');
    const d = data('/x/web-interface/view?bvid=' + value);
    const episode = (aid,cid,title) => /^\d+$/.test(String(aid)) && /^\d+$/.test(String(cid)) ? label(title) + '$' + aid + '_' + cid : '';
    const groups = [{ name: 'bilibili · 分P', episodes: (d.pages || []).map(p => episode(d.aid,p.cid,p.part || 'P'+p.page)).filter(Boolean) }];
    const collection = (d.ugc_season?.sections || []).flatMap(s => s.episodes || []);
    if (collection.length > 1) groups.push({ name: 'bilibili · ' + label(d.ugc_season.title || '合集'), episodes: collection.map(e => episode(e.aid,e.cid || e.pages?.[0]?.cid,e.title || e.aid)).filter(Boolean) });
    const available = groups.filter(g => g.episodes.length);
    if (!available.length) throw new Error('bilibili：未取得可播放分P');
    return { list: [{ ...card(d), vod_content: (clean(d.desc) ? '【视频简介】\n' + clean(d.desc) : '') + commentPreview(d.aid), vod_director:categoryLink('comments_'+d.bvid+'_3','全部评论')+categoryLink('comments_'+d.bvid+'_2','最新评论'), vod_actor: clean(d.owner?.name), vod_year: d.pubdate ? String(new Date(d.pubdate*1000).getFullYear()) : '', type_name: clean(d.tname), vod_play_from: available.map(g => g.name).join('$$$'), vod_play_url: available.map(g => g.episodes.join('#')).join('$$$') }] };
  },
  play(flag, address) {
    if (!/^\d{1,20}_\d{1,20}$/.test(String(address))) throw new Error('bilibili：无效播放编号');
    const [avid,cid] = String(address).split('_');
    guest();
    const d = data('/x/player/wbi/playurl?' + wbi({ avid,cid,qn:80,fnval:4048,fnver:0,try_look:1,...PLAYER_DEVICE }));
    if (Number(d.is_preview) === 1) throw new Error('bilibili：当前仅返回试看，请通过有权限的账号观看');
    const labels = Object.fromEntries((d.support_formats || []).map(f => [f.quality, f.new_description || f.display_desc]));
    const valid = v => v.urls.length && v.initialization && v.indexRange;
    const video = (d.dash?.video || []).filter(v => Number(v.id) <= 80).map(v => representation(v,labels)).filter(valid).sort((a,b) => b.id-a.id || Number(!a.codecs.startsWith('avc1'))-Number(!b.codecs.startsWith('avc1')));
    const audio = (d.dash?.audio || []).map(v => representation(v,{})).filter(valid).sort((a,b) => b.bandwidth-a.bandwidth);
    const duration = Number(d.timelength)/1000 || Number(d.dash?.duration)||0;
    const danmaku = API+'/x/v2/dm/web/seg.so?type=1&oid='+cid;
    if (video.length && audio.length) return { parse:0,url:video[0].urls[0],header:HEADERS,dash:{ video,audio,duration },duration,danmaku };
    if (d.durl?.length === 1 && /mp4/i.test(d.format || '') && /^https?:\/\//.test(d.durl[0].url)) return { parse:0,url:d.durl[0].url,header:HEADERS,duration,danmaku };
    throw new Error('bilibili：未返回可用音视频流，请稍后再试');
  }
};
