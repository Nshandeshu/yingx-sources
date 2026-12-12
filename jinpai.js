// 金牌影院：影匣 type: 3 源。仅使用匿名接口允许播放的线路。
const API = 'https://ady.wxojcopfw.com/mw-movie/anonymous/';
const REFERER = 'https://www.vv3nwjk.com/';
const KEY = 'cb808529bae6b6be45ecfab29a4889bc';
const ID = /^\d{1,20}$/;
const TYPES = [['1', '电影'], ['2', '电视剧'], ['3', '综艺'], ['4', '动漫'], ['88', '短剧']];
let deviceId = 'yingxia-' + Date.now().toString(36) + Math.random().toString(36).slice(2);

// 自包含 MD5 / SHA-1，无需 Node、浏览器或额外远程依赖。
function digest(text, md5) {
  const bytes = [];
  const encoded = encodeURIComponent(text);
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === '%') { bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(encoded.charCodeAt(i));
  }
  const length = bytes.length;
  bytes.push(128);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const bits = length * 8;
  for (let i = 0; i < 8; i++) bytes.push(Math.floor(bits / Math.pow(256, md5 ? i : 7 - i)) & 255);
  let state = md5 ? [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476] : [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const rotate = (n, b) => (n << b) | (n >>> (32 - b));
  const shifts = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let offset = 0; offset < bytes.length; offset += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) {
      const p = offset + i * 4;
      words[i] = md5 ? bytes[p] | bytes[p + 1] << 8 | bytes[p + 2] << 16 | bytes[p + 3] << 24 : bytes[p] << 24 | bytes[p + 1] << 16 | bytes[p + 2] << 8 | bytes[p + 3];
    }
    let [a, b, c, d, e] = state;
    for (let i = 0; i < (md5 ? 64 : 80); i++) {
      let f, k, g;
      if (md5) {
        if (i < 16) { f = (b & c) | (~b & d); g = i; }
        else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
        else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
        else { f = c ^ (b | ~d); g = (7 * i) % 16; }
        k = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
        const next = (b + rotate((a + f + k + words[g]) | 0, shifts[Math.floor(i / 16) * 4 + i % 4])) | 0;
        a = d; d = c; c = b; b = next;
      } else {
        if (i >= 16) words[i] = rotate(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1);
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const next = (rotate(a, 5) + f + e + k + words[i]) | 0;
        e = d; d = c; c = rotate(b, 30); b = a; a = next;
      }
    }
    const values = md5 ? [a, b, c, d] : [a, b, c, d, e];
    state = state.map((v, i) => (v + values[i]) | 0);
  }
  return state.map(word => {
    let out = '';
    for (let i = 0; i < 4; i++) out += ((word >>> ((md5 ? i : 3 - i) * 8)) & 255).toString(16).padStart(2, '0');
    return out;
  }).join('');
}

function request(path, params = {}) {
  const t = String(Date.now());
  const keys = Object.keys(params).sort();
  const raw = keys.map(k => k + '=' + params[k]).concat('key=' + KEY, 't=' + t).join('&');
  const sign = digest(digest(raw, true), false);
  const query = keys.map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
  const reply = globalThis.req(API + path + (query ? '?' + query : ''), {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: REFERER, 'client-type': '1', deviceId, t, sign },
    timeout: 15000,
    redirect: false
  });
  if (reply.code !== 200 || !reply.content) throw new Error('金牌影院接口暂时无法访问（HTTP ' + reply.code + '）');
  let result;
  try { result = JSON.parse(reply.content); } catch { throw new Error('金牌影院返回了无法识别的数据'); }
  if (result.code !== 200 || result.data == null) throw new Error('金牌影院：' + (result.msg || '接口异常'));
  return result.data;
}
const clean = value => String(value == null ? '' : value).replace(/<[^>]*>/g, '').trim();
const validId = value => {
  const id = String(value);
  if (!ID.test(id)) throw new Error('无效的影片或选集编号');
  return id;
};
function card(v) {
  return { vod_id: String(v.vodId), vod_name: clean(v.vodName), vod_pic: /^https:\/\//.test(v.vodPic || '') ? v.vodPic : '', vod_remarks: clean(v.vodRemarks) };
}
function listing(data, page) {
  if (!Array.isArray(data.list)) throw new Error('金牌影院列表数据格式已变化');
  const list = data.list.filter(v => v && ID.test(String(v.vodId)) && clean(v.vodName)).map(card);
  return { list, page, pagecount: Math.max(page, Number(data.totalPage) || page), limit: Number(data.pageSize) || 20, total: Number(data.totalCount) || 0 };
}
const pageNumber = pg => Math.max(1, parseInt(pg, 10) || 1);
function category(tid, pg) {
  const page = pageNumber(pg), type = validId(tid);
  if (!TYPES.some(t => t[0] === type)) throw new Error('不支持的分类');
  return listing(request('video/list', { type1: type, pageNum: page, pageSize: 20 }), page);
}

export default {
  init() {},
  home() { return { class: TYPES.map(([type_id, type_name]) => ({ type_id, type_name })) }; },
  homeVod() { return category('1', 1); },
  category,
  search(query, quick, pg) {
    const page = pageNumber(pg), keyword = String(query || '').trim();
    if (!keyword) return { list: [], page, pagecount: page };
    return listing(request('video/searchByWordPageable', { keyword, pageNum: page, pageSize: 20 }), page);
  },
  detail(value) {
    const id = validId(value), v = request('video/detail', { id });
    if (String(v.vodId) !== id || !Array.isArray(v.episodeList)) throw new Error('金牌影院详情数据格式已变化');
    const episodes = v.episodeList.filter(e => ID.test(String(e.nid))).slice().sort((a, b) => Number(a.sort) - Number(b.sort));
    return { list: [{ ...card(v), type_name: clean(v.typeName), vod_year: clean(v.vodYear), vod_area: clean(v.vodArea), vod_actor: clean(v.vodActor), vod_director: clean(v.vodDirector), vod_content: clean(v.vodContent),
      vod_play_from: '金牌影院', vod_play_url: episodes.map(e => clean(e.name).replace(/[$#]/g, ' ') + '$' + id + '/' + e.nid).join('#') }] };
  },
  play(flag, address) {
    const parts = String(address).split('/');
    if (parts.length !== 2) throw new Error('无效的播放编号');
    const id = validId(parts[0]), nid = validId(parts[1]);
    const data = request('v2/video/episode/url', { clientType: 1, id, nid });
    const candidates = (Array.isArray(data.list) ? data.list : []).filter(v => v.flag === true && v.needLogin === false && /^https:\/\//.test(v.url || '')).sort((a, b) => Number(b.resolution) - Number(a.resolution));
    if (!candidates.length) throw new Error('本集暂未提供免登录可播放的线路');
    return { parse: 0, url: candidates[0].url, header: { 'User-Agent': 'Mozilla/5.0', Referer: REFERER } };
  }
};
