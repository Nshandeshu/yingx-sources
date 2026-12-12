// flixflop · yingx source, public anonymous endpoints.
const ORIGIN = 'https://www.flixflop.com';
const ID = /^\d{1,25}$/;
const HEADERS = { 'User-Agent': 'Mozilla/5.0', Referer: ORIGIN + '/' };
const TYPES = [['151438147786375168', '电影'], ['151438147794763777', '电视剧'], ['151438147807346690', '动漫'], ['151438147807346691', '综艺'], ['151438147807346693', '体育'], ['204814944317734918', '电影解说'], ['331153971999670710', '短剧']];
const clean = v => String(v == null ? '' : v).replace(/<[^>]*>/g, '').trim();
function id(value) {
  const result = String(value);
  if (!ID.test(result)) throw new Error('flixflop：无效编号');
  return result;
}
function request(path) {
  const reply = globalThis.req(ORIGIN + '/api/v1/' + path, { headers: HEADERS, timeout: 15000, redirect: false });
  if (reply.code !== 200 || !reply.content) throw new Error('flixflop 请求失败（HTTP ' + reply.code + '）');
  let result;
  try { result = JSON.parse(reply.content); } catch { throw new Error('flixflop 返回数据格式异常'); }
  if (result.data == null) throw new Error('flixflop 未返回数据');
  return result;
}
function cards(items) {
  if (!Array.isArray(items)) throw new Error('flixflop 列表格式已变化');
  return items.filter(v => v && ID.test(String(v.video_id)) && clean(v.title)).map(v => ({ vod_id: String(v.video_id), vod_name: clean(v.title), vod_pic: /^https:\/\//.test(v.cover_image || '') ? v.cover_image : '', vod_remarks: clean(v.remarks) }));
}
const pageNumber = pg => Math.max(1, parseInt(pg, 10) || 1);
function category(tid, pg) {
  const type = id(tid), page = pageNumber(pg);
  if (!TYPES.some(t => t[0] === type)) throw new Error('flixflop：不支持的分类');
  const result = request('explore/' + type + '?page=' + page + '&per_page=20');
  return { list: cards(result.data), page, pagecount: Math.max(page, Math.ceil(Number(result.meta?.count || 0) / 20)), total: Number(result.meta?.count || 0), limit: 20 };
}
function sources(videoId) {
  const data = request('videos/' + videoId + '/sources').data;
  if (!Array.isArray(data)) throw new Error('flixflop 线路格式已变化');
  return data.filter(s => ID.test(String(s.source_id))).map(s => ({ id: String(s.source_id), name: clean(s.name).replace(/[$#]/g, ' '), episodes: String(s.url || '').split('#').map(entry => {
    const p = entry.indexOf('$');
    return { name: clean(entry.slice(0, p)).replace(/[$#]/g, ' '), url: entry.slice(p + 1), valid: p > 0 };
  }).filter(e => e.valid && /^https:\/\//.test(e.url)) })).filter(s => s.episodes.length);
}
export default {
  init() {},
  home() { return { class: TYPES.map(([type_id, type_name]) => ({ type_id, type_name })) }; },
  homeVod() { return category(TYPES[0][0], 1); },
  category,
  search(query, quick, pg) {
    const page = pageNumber(pg), keyword = String(query || '').trim();
    if (!keyword || page > 1) return { list: [], page, pagecount: page };
    // The site's search returns one ranked result set, without numbered pages.
    return { list: cards(request('explore/search?query=' + encodeURIComponent(keyword)).data), page: 1, pagecount: 1 };
  },
  detail(value) {
    const videoId = id(value), v = request('videos/' + videoId + '/metadata').data;
    if (String(v.video_id) !== videoId) throw new Error('flixflop 详情编号不匹配');
    const lines = sources(videoId);
    const names = list => (Array.isArray(list) ? list : []).map(x => clean(x.name)).filter(Boolean).join(', ');
    return { list: [{ ...cards([v])[0], type_name: clean(v.category), vod_content: clean(v.description), vod_year: clean(v.published_year), vod_area: clean(v.area), vod_actor: names(v.actors), vod_director: names(v.directors),
      vod_play_from: lines.map(s => s.name || s.id).join('$$$'),
      vod_play_url: lines.map(s => s.episodes.map((e, i) => e.name + '$' + videoId + '/' + s.id + '/' + i).join('#')).join('$$$') }] };
  },
  play(flag, address) {
    const parts = String(address).split('/');
    if (parts.length !== 3 || !/^\d{1,6}$/.test(parts[2])) throw new Error('flixflop：无效播放编号');
    const videoId = id(parts[0]), sourceId = id(parts[1]);
    const line = sources(videoId).find(s => s.id === sourceId);
    const episode = line?.episodes[Number(parts[2])];
    if (!episode) throw new Error('flixflop 选集已变化，请刷新详情');
    return { parse: 0, url: episode.url, header: { ...HEADERS } };
  }
};
