const https = require('node:https');

// No cookie jar: only these public endpoints are exposed to the page.
function upstream(path) {
  return new Promise((resolve, reject) => {
    const request = https.get('https://api.bilibili.com' + path, {
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' },
      timeout: 15000
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        body += chunk;
        if (body.length > 4_000_000) response.destroy(new Error('Response too large'));
      });
      response.on('error', reject);
      response.on('end', () => {
        try {
          if (response.statusCode !== 200) throw new Error('Bilibili HTTP ' + response.statusCode);
          const json = JSON.parse(body);
          if (json.code !== 0 || !json.data) throw new Error(json.message || 'Bilibili ' + json.code);
          resolve(json.data);
        } catch (error) { reject(error); }
      });
    });
    request.on('timeout', () => request.destroy(new Error('Bilibili request timed out')));
    request.on('error', reject);
  });
}
function digits(value) { return /^\d{1,20}$/.test(value || ''); }
function apiPath(url) {
  const q = url.searchParams;
  if (url.pathname === '/api/video' && /^BV[0-9A-Za-z]{10}$/.test(q.get('bvid') || '')) {
    return '/x/web-interface/view?bvid=' + q.get('bvid');
  }
  if (url.pathname === '/api/comments' && digits(q.get('aid')) && ['2', '3'].includes(q.get('mode'))) {
    if (q.has('cursor') && !digits(q.get('cursor'))) return null;
    return `/x/v2/reply/main?type=1&oid=${q.get('aid')}&mode=${q.get('mode')}&ps=20` + (q.has('cursor') ? '&next=' + q.get('cursor') : '');
  }
  if (url.pathname === '/api/replies' && digits(q.get('aid')) && digits(q.get('root')) && /^[1-9]\d{0,5}$/.test(q.get('page') || '')) {
    return `/x/v2/reply/reply?type=1&oid=${q.get('aid')}&root=${q.get('root')}&pn=${q.get('page')}&ps=20`;
  }
  return null;
}
function createHandler(readAsset, extra) {
  return async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    try {
      const url = new URL(request.url, 'http://localhost');
      if (extra && await extra(request, response, url)) return;
      if (request.method !== 'GET') { response.writeHead(405).end(); return; }
      if (url.pathname.startsWith('/api/')) {
        const path = apiPath(url);
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (!path) { response.writeHead(400).end(JSON.stringify({ error: 'Invalid request' })); return; }
        response.end(JSON.stringify({ data: await upstream(path) }));
        return;
      }
      const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
      const file = files[url.pathname];
      if (!file) { response.writeHead(404).end(); return; }
      response.setHeader('Content-Type', file[1] + '; charset=utf-8');
      response.end(await readAsset(file[0]));
    } catch (error) {
      response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: error.message }));
    }
  };
}
module.exports = { upstream, apiPath, createHandler };
