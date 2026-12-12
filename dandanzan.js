// dandanzan · yingx source
const ORIGIN = 'https://dandanzan.net';
const HEADERS = { 'User-Agent': 'Mozilla/5.0', Referer: ORIGIN + '/' };
const TYPES = [['dianying', '电影'], ['dianshiju', '电视剧'], ['zongyi', '综艺'], ['dongman', '动漫']];
const PATH = /^\/(?:dianying|dianshiju|zongyi|dongman|jilupian)\/\d{1,20}\.html$/;
function text(v) {
  return String(v || '').replace(/<[^>]*>/g, '').replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => String.fromCodePoint(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n))).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
}
function fetchText(path) {
  const r = globalThis.req(ORIGIN + path, { headers: HEADERS, timeout: 15000, redirect: false });
  if (r.code !== 200 || !r.content) throw new Error('dandanzan 请求失败（HTTP ' + r.code + '）');
  return r.content;
}
function cards(html) {
  const list = [], seen = new Set();
  for (const match of html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = match[1], link = block.match(/<a\b[^>]*href="([^"]+)"[^>]*class="thumbnail"/i), image = block.match(/<img\b[^>]*src="([^"]+)"/i), title = block.match(/<h2\b[^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i);
    if (!link || !PATH.test(link[1]) || !title || seen.has(link[1])) continue;
    seen.add(link[1]);
    list.push({ vod_id: link[1], vod_name: text(title[1]), vod_pic: image ? ORIGIN + image[1] : '', vod_remarks: text(block.match(/class="note"[^>]*>([\s\S]*?)<\/div>/i)?.[1]) });
  }
  return list;
}
function page(html, pg) { return { list: cards(html), page: pg, pagecount: pg }; }
function validPath(value) {
  const path = String(value);
  if (!PATH.test(path)) throw new Error('dandanzan：无效影片编号');
  return path;
}
function episodes(html) {
  return Array.from(html.matchAll(/<li\b[^>]*ep_slug="([\w-]+)"[^>]*>([\s\S]*?)<\/li>/gi)).filter(m => m[1] !== 'other').map(m => ({ slug: m[1], name: text(m[2]).replace(/[$#]/g, ' ') })).reverse();
}
export default {
  init() {},
  home() { return { class: TYPES.map(([type_id, type_name]) => ({ type_id, type_name })) }; },
  homeVod() { return page(fetchText('/'), 1); },
  category(tid, pg) {
    const p = Math.max(1, parseInt(pg, 10) || 1);
    if (!TYPES.some(t => t[0] === String(tid))) throw new Error('dandanzan：无效分类');
    return p > 1 ? { list: [], page: p, pagecount: p } : page(fetchText('/' + tid + '/'), p);
  },
  search(query, quick, pg) {
    const p = Math.max(1, parseInt(pg, 10) || 1), keyword = String(query || '').trim();
    return !keyword || p > 1 ? { list: [], page: p, pagecount: p } : page(fetchText('/so?q=' + encodeURIComponent(keyword)), p);
  },
  detail(value) {
    const path = validPath(value), html = fetchText(path), eps = episodes(html);
    const title = html.match(/<h1\b[^>]*class="product-title"[^>]*>([\s\S]*?)<\/h1>/i);
    if (!title) throw new Error('dandanzan 详情格式已变化');
    const field = name => text(html.match(new RegExp('class="product-excerpt"[^>]*>\\s*' + name + '：\\s*<span>([\\s\\S]*?)<\\/span>', 'i'))?.[1]);
    const number = path.match(/\/(\d+)\.html$/)[1];
    return { list: [{ vod_id: path, vod_name: text(title[1]), vod_pic: ORIGIN + '/image/' + number + '.jpg', vod_content: field('剧情简介'), vod_actor: field('主演'), vod_director: field('导演'), vod_area: field('制片国家/地区'), type_name: field('类型'), vod_play_from: 'dandanzan', vod_play_url: eps.map(e => e.name + '$' + path + '|' + e.slug).join('#') }] };
  },
  play(flag, address) {
    const parts = String(address).split('|');
    if (parts.length !== 2 || !/^[\w-]{1,50}$/.test(parts[1])) throw new Error('dandanzan：无效选集编号');
    const path = validPath(parts[0]), number = path.match(/\/(\d+)\.html$/)[1];
    let data;
    try { data = JSON.parse(fetchText('/fetch_plays/' + number + '/' + parts[1])); } catch (e) { throw new Error('dandanzan 无法获取播放数据：' + e.message); }
    const urls = (Array.isArray(data.video_plays) ? data.video_plays : []).map(v => {
      try { return decodeURIComponent(v.play_data || ''); } catch { return ''; }
    }).filter(url => /^https:\/\//.test(url));
    if (!urls.length) throw new Error('dandanzan 本集暂无可用播放地址');
    // Match the website's same-origin referrer policy for external media.
    return { parse: 0, url: urls[0], header: { 'User-Agent': 'Mozilla/5.0' } };
  }
};
