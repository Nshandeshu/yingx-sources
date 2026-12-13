import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import http from 'node:http';
import { HostSession } from '../tvbox-silicon/Tools/yingxia-cli/src/session.mjs';
import { createAppleCaller } from '../tvbox-silicon/Tools/yingxia-cli/src/device/apple.mjs';
import { apiPath } from './experiments/bili-comments/server.mjs';

const bundle = new URL('./bilibili-comments.js', import.meta.url);
assert.equal(createHash('md5').update(fs.readFileSync(bundle)).digest('hex'), fs.readFileSync(new URL(bundle.href + '.md5'), 'utf8').trim());
for (const path of ['/api/comments?aid=1&mode=3&cursor=x', '/api/replies?aid=1&root=2&page=0', '/api/video?bvid=bad', '/api/proxy?url=https://example.com']) {
  assert.equal(apiPath(new URL(path, 'http://localhost')), null);
}
console.log('PASS bundle checksum and API parameter validation');
const download = http.createServer((request, response) => {
  if (request.url === '/bilibili-comments.js') response.end(fs.readFileSync(bundle));
  else response.writeHead(404).end();
});
await new Promise(resolve => download.listen(0, '127.0.0.1', resolve));
download.unref();
const origin = new URL(`http://127.0.0.1:${download.address().port}/bilibili-comments.json`);
const site = { ...JSON.parse(fs.readFileSync(new URL('./bilibili-comments.json', import.meta.url))).sites[0], api: new URL('/bilibili-comments.js', origin).href };
const bvid = 'BV1rpWjevEip';
for (const device of ['mac', 'iphone']) {
  const context = { site, origin, device };
  const host = device === 'mac' ? new HostSession(context) : await createAppleCaller(context);
  try {
    const config = (await host.call({ catConfig: '1' })).result;
    assert.equal(config.video.sites[0].api, site.catPawOpen);
    const home = (await host.call({})).result;
    assert.ok(home.list.some(v => v.vod_id === 'comments'));
    const category = (await host.call({ t: 'popular', pg: '1' })).result;
    assert.ok(category.list.length > 0);
    const search = (await host.call({ wd: 'https://www.bilibili.com/video/' + bvid, pg: '1' })).result;
    assert.equal(search.list[0].vod_id, 'web_' + bvid);
    const detail = (await host.call({ ids: 'web_' + bvid })).result.list[0];
    assert.ok(!detail.vod_play_url);
    const url = detail.vod_content.match(/http:\/\/127\.0\.0\.1:\d+\/\?bvid=BV[0-9A-Za-z]{10}/)?.[0];
    assert.ok(url, 'detail must expose the current in-app web address');
    const page = await (await fetch(url)).text();
    assert.ok(page.includes('id="comments"'));
    const api = async (path, params) => {
      const response = await fetch(new URL('/api/' + path + '?' + new URLSearchParams(params), url), { headers: { Cookie: 'buvid3=must-not-forward' } });
      const json = await response.json();
      assert.equal(response.status, 200, JSON.stringify(json));
      return json.data;
    };
    const video = await api('video', { bvid });
    const first = await api('comments', { aid: video.aid, mode: '3' });
    const second = await api('comments', { aid: video.aid, mode: '3', cursor: first.cursor.next });
    assert.equal(first.cursor.is_end, false);
    assert.ok(first.replies.length > 3);
    assert.ok(second.replies.length > 0);
    assert.ok(second.replies.some(v => !first.replies.some(p => p.rpid === v.rpid)));
    const root = [...(first.top_replies || []), ...first.replies].find(v => v.rcount > 20);
    assert.ok(root);
    const replies = await api('replies', { aid: video.aid, root: root.rpid, page: 2 });
    assert.ok(replies.replies.length > 0);
    const newest = await api('comments', { aid: video.aid, mode: '2' });
    assert.ok(newest.cursor);
    console.log(`PASS ${device}: source config, home, popular, BV search, in-app page; comments ${first.replies.length}/${second.replies.length}; replies page 2 ${replies.replies.length}; newest accepted`);
  } finally { host.close(); }
}
download.close();
