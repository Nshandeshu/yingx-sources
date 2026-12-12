// freeok · yingx source. FreeOK catalog + its public qinghe backup links.
const ORIGIN = 'http://freeok.day';
const QINGHE = 'https://qh2.movie1080.online';
const TYPES = [['1', '电影'], ['2', '连续剧'], ['3', '动漫'], ['4', '综艺']];
const PLAY_PATH = /^\/vodplay\/\d{1,12}-\d{1,4}-\d{1,6}\.html$/;
const SHARE = /^https:\/\/vip\.dytt-(?:cinema|film|tvs|cine|hot)\.com\/share\/[a-f0-9]{32}$/;
const UA = 'Mozilla/5.0';
function text(v) {
  return String(v || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}
const label = v => text(v).replace(/[$#]/g, ' ');
function fetchText(url, allowEmpty = false) {
  const r = globalThis.req(url, { headers: { 'User-Agent': UA }, timeout: 15000 });
  if (r.code !== 200 || (!r.content && !allowEmpty)) throw new Error('freeok 请求失败（HTTP ' + r.code + '）');
  return r.content;
}
function absolute(url, origin) {
  return /^https?:\/\//.test(url) ? url : url.startsWith('//') ? 'https:' + url : origin + (url.startsWith('/') ? '' : '/') + url;
}
function cards(html) {
  const list = [], seen = new Set();
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const id = m[1].match(/href="\/detail\/(\d{1,12})\.html"/), image = m[2].match(/<img\b[^>]*data-original="([^"]+)"[^>]*>/i);
    if (!id || !image || seen.has(id[1])) continue;
    const title = text(m[1].match(/title="([^"]+)"/)?.[1] || image[0].match(/alt="([^"]+)"/)?.[1]);
    if (!title) continue;
    seen.add(id[1]);
    list.push({ vod_id: id[1], vod_name: title, vod_pic: absolute(text(image[1]), ORIGIN), vod_remarks: text(m[2].match(/class="module-item-note"[^>]*>([\s\S]*?)<\/div>/)?.[1]) });
  }
  return list;
}
const pageNumber = pg => Math.max(1, parseInt(pg, 10) || 1);
function page(html, pg) {
  return { list: cards(html), page: pg, pagecount: /<a\b[^>]*>\s*下一页\s*<\/a>/.test(html) ? pg + 1 : pg };
}
function player(path) {
  if (!PLAY_PATH.test(path)) throw new Error('freeok：无效选集编号');
  const html = fetchText(QINGHE + path), match = html.match(/var player_\w+\s*=\s*(\{[^<]+\})\s*;?\s*<\/script>/);
  if (!match) throw new Error('freeok：青禾播放页格式已变化');
  const data = JSON.parse(match[1]);
  if (Number(data.encrypt) !== 0) throw new Error('freeok：此线路编码暂不支持');
  return data;
}
function supported(url) { return /^https:\/\/[^\s<>"']+\.m3u8(?:\?[^\s<>"']*)?$/.test(url || '') || SHARE.test(url || ''); }
function lines(html) {
  const names = Array.from((html.match(/class="anthology-tab\b[\s\S]*?<div class="anthology-list\b/)?.[0] || '').matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)).map(m => label(m[1]));
  const groups = Array.from(html.matchAll(/<ul\b[^>]*class="anthology-list-play[^>]*>([\s\S]*?)<\/ul>/g));
  const result = [];
  for (let i = 0; i < groups.length; i++) {
    const eps = Array.from(groups[i][1].matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)).filter(m => PLAY_PATH.test(m[1])).map(m => ({ path: m[1], name: label(m[2]) }));
    if (!eps.length) continue;
    // Public official-platform pages still need a separate parser; omit those lines.
    try {
      if (supported(player(eps[0].path).url)) result.push({ name: 'qinghe · ' + (names[i] || String(i + 1)), episodes: eps });
    } catch { /* A failed backup must not hide other available backups. */ }
  }
  return result;
}
export default {
  init() {},
  home() { return { class: TYPES.map(([type_id, type_name]) => ({ type_id, type_name })) }; },
  homeVod() { return page(fetchText(ORIGIN + '/'), 1); },
  category(tid, pg) {
    if (!TYPES.some(t => t[0] === String(tid))) throw new Error('freeok：无效分类');
    const p = pageNumber(pg);
    return page(fetchText(ORIGIN + '/show/' + tid + '--------' + p + '---.html'), p);
  },
  search(query, quick, pg) {
    const p = pageNumber(pg), keyword = String(query || '').trim();
    if (!keyword) return { list: [], page: p, pagecount: p };
    const path = p === 1 ? '/search/-------------.html?wd=' + encodeURIComponent(keyword) : '/search/' + encodeURIComponent(keyword) + '----------' + p + '---.html';
    return page(fetchText(ORIGIN + path), p);
  },
  detail(value) {
    const id = String(value);
    if (!/^\d{1,12}$/.test(id)) throw new Error('freeok：无效影片编号');
    const html = fetchText(ORIGIN + '/detail/' + id + '.html');
    const title = text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
    if (!title) throw new Error('freeok：详情格式已变化');
    const link = html.match(/href="https?:\/\/movie\.qhdaohang\.cn\/voddetail\/(\d{1,12})\.html"/);
    if (!link) throw new Error('freeok：本片未提供已适配的 qinghe 线路，请换片或换源');
    const available = lines(fetchText(QINGHE + '/voddetail/' + link[1] + '.html'));
    if (!available.length) throw new Error('freeok：本片暂无可用直连备用线路，请换片或换源');
    const field = name => text(html.match(new RegExp('module-info-item-title">' + name + '：<\\/span><div class="module-info-item-content">([\\s\\S]*?)<\\/div>'))?.[1]);
    const image = html.match(/class="module-info-poster"[\s\S]*?data-original="([^"]+)"/);
    return { list: [{ vod_id: id, vod_name: title, vod_pic: image ? absolute(text(image[1]), ORIGIN) : '', vod_content: text(html.match(/class="module-info-introduction-content[^>]*>([\s\S]*?)<\/div>/)?.[1]), vod_actor: field('主演'), vod_director: field('导演'), vod_remarks: field('备注'),
      vod_play_from: available.map(l => l.name).join('$$$'), vod_play_url: available.map(l => l.episodes.map(e => e.name + '$' + e.path).join('#')).join('$$$') }] };
  },
  play(flag, address) {
    let url = player(String(address)).url;
    if (!supported(url)) throw new Error('freeok：本集线路暂不支持直连');
    if (SHARE.test(url)) {
      // Some share URLs have an empty cached response; their slash form serves the page.
      const html = fetchText(url, true) || fetchText(url + '/');
      const match = html.match(/const url\s*=\s*"(\/[^"\s]+\.m3u8\?[^"\s]+)"/);
      if (!match) throw new Error('freeok：分享页未返回视频清单');
      url = url.match(/^https:\/\/[^/]+/)[0] + text(match[1]);
    }
    return { parse: 0, url, header: { 'User-Agent': UA } };
  }
};
