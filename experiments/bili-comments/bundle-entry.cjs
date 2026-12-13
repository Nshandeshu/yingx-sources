const http = require('node:http');
const service = require('./service.cjs');
const sourcePath = '/spider/bilibili-comments/3';
const source = { key: 'bilibili.web-comments', name: 'bilibili · 网页评论', type: 3, api: sourcePath, searchable: 1, quickSearch: 0, filterable: 0, yingxia: { tmdb: false } };
const entry = { vod_id: 'comments', vod_name: 'bilibili · 输入 BV 号查看评论', vod_remarks: '打开详情 → 打开配置中心' };
function card(video) {
  return { vod_id: 'web_' + video.bvid, vod_name: video.title, vod_pic: String(video.pic || '').replace(/^http:/, 'https:'), vod_remarks: video.owner?.name || '' };
}
function send(response, value) {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(value));
}
async function body(request) {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 65536) throw new Error('Request too large');
  }
  return text ? JSON.parse(text) : {};
}
async function popular(page) {
  const result = await service.upstream('/x/web-interface/popular?ps=20&pn=' + page);
  return { list: (result.list || []).filter(v => /^BV[0-9A-Za-z]{10}$/.test(v.bvid)).map(card), page, pagecount: result.no_more || !result.list?.length ? page : page + 1 };
}
async function routes(request, response, url) {
  if (url.pathname === '/config' && request.method === 'GET') {
    send(response, { video: { sites: [source] } }); return true;
  }
  if (!url.pathname.startsWith(sourcePath + '/')) return false;
  if (request.method !== 'POST') { response.writeHead(405).end(); return true; }
  const params = await body(request);
  const action = url.pathname.slice(sourcePath.length + 1);
  switch (action) {
    case 'init': send(response, {}); break;
    case 'home': send(response, { class: [{ type_id: 'popular', type_name: '热门视频评论' }], list: [entry] }); break;
    case 'homeVod': send(response, { list: [entry, ...(await popular(1)).list] }); break;
    case 'category': {
      if (params.id !== 'popular') throw new Error('无效分类');
      send(response, await popular(Math.max(1, parseInt(params.page, 10) || 1))); break;
    }
    case 'search': {
      const bvid = String(params.wd || '').match(/BV[0-9A-Za-z]{10}/)?.[0];
      send(response, { list: bvid ? [card(await service.upstream('/x/web-interface/view?bvid=' + bvid))] : [], page: 1, pagecount: 1 }); break;
    }
    case 'detail': {
      const id = Array.isArray(params.id) ? params.id[0] : params.id;
      const bvid = /^web_(BV[0-9A-Za-z]{10})$/.exec(String(id))?.[1];
      if (id !== 'comments' && !bvid) throw new Error('无效视频编号');
      const video = bvid ? card(await service.upstream('/x/web-interface/view?bvid=' + bvid)) : entry;
      // No episodes makes the app expose its existing in-app web page button.
      const address = 'http://127.0.0.1:' + request.socket.localPort + '/' + (bvid ? '?bvid=' + bvid : '');
      send(response, { list: [{ ...video, vod_content: '点击“打开配置中心”查看评论。可输入 BV 号或视频链接，支持最热、最新、全文及楼中楼分页。\n' + address }] }); break;
    }
    default: response.writeHead(404).end();
  }
  return true;
}
let server;
exports.start = async () => {
  if (server?.listening) return;
  server = catServerFactory(service.createHandler(name => assets[name], routes));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
};
