import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const script = fs.readFileSync(new URL('./bilibili.js', import.meta.url), 'utf8').replace('export default {', 'globalThis.source = {');
function fixture(primary, fallback) {
  const calls = [];
  const context = vm.createContext({ req(url, options = {}) {
    calls.push({ url, options });
    const path = new URL(url).pathname;
    if (path === '/x/web-interface/nav') return { code: 200, content: JSON.stringify({ code: -101, data: { wbi_img: { img_url: 'https://example.com/' + 'a'.repeat(32) + '.png', sub_url: 'https://example.com/' + 'b'.repeat(32) + '.png' } } }) };
    if (path === '/x/frontend/finger/spi') return { code: 200, content: JSON.stringify({ code: 0, data: { b_3: 'guest-triggers-verification' } }) };
    const answer = path.includes('/wbi/') ? primary : fallback;
    assert.ok(answer, 'unexpected request: ' + path);
    return { code: answer.http ?? 200, content: answer.raw ?? JSON.stringify(answer) };
  } });
  vm.runInContext(script, context);
  context.source.init({ cookie: 'buvid3=stale; SESSDATA=account-must-not-leak' });
  return { source: context.source, calls };
}
const good = { code: 0, data: { result: [{ bvid: 'BV1234567890', title: '<em>修仙</em>入门', pic: '//example.com/cover.jpg' }], numPages: 7, numResults: 130, pagesize: 20 } };
const blocked = { code: 0, data: { v_voucher: 'verification-required' } };
const direct = fixture(good);
const result = direct.source.search('修仙', false, 2);
assert.equal(result.list[0].vod_name, '修仙入门');
assert.equal(result.page, 2);
assert.equal(result.pagecount, 7);
for (const { url, options } of direct.calls) {
  assert.notEqual(new URL(url).pathname, '/x/frontend/finger/spi', 'search must not create a guest session');
  assert.equal(options.cookies, false, 'search and signing must bypass the runtime cookie store');
  assert.ok(!options.headers?.Cookie, 'search must not send source cookies');
}
assert.equal(direct.calls.filter(c => c.url.includes('/search/type?')).length, 1);
for (const failure of [blocked, { code: -352, message: 'risk' }, { http: 412, raw: '<html>blocked</html>' }, { code: 0, data: {} }]) {
  const f = fixture(failure, good);
  const page = f.source.search(' 修仙 ', false, 2);
  assert.equal(page.list.length, 1);
  const requests = f.calls.filter(c => c.url.includes('/search/type?'));
  assert.equal(requests.length, 2, 'one bounded fallback request');
  assert.equal(new URL(requests[1].url).pathname, '/x/web-interface/search/type');
  for (const { url, options } of requests) {
    assert.equal(new URL(url).searchParams.get('keyword'), '修仙');
    assert.equal(new URL(url).searchParams.get('page'), '2');
    assert.equal(options.cookies, false);
    assert.ok(!options.headers?.Cookie);
  }
}
const empty = fixture({ code: 0, data: { result: [], numPages: 0 } });
assert.equal(empty.source.search('no results', false, 1).list.length, 0);
assert.equal(empty.calls.filter(c => c.url.includes('/search/type?')).length, 1, 'empty results are not verification failures');
const failed = fixture(blocked, blocked);
assert.throws(() => failed.source.search('修仙', false, 1), /验证/);
assert.equal(failed.calls.filter(c => c.url.includes('/search/type?')).length, 2);
const blank = fixture(good);
assert.equal(blank.source.search(' ', false, 1).list.length, 0);
assert.equal(blank.calls.length, 0);
console.log('PASS anonymous signed search, bounded compatibility fallback, page/keyword preservation, valid empty results and visible failures');

if (process.argv.includes('--live')) {
  const { default: http } = await import('node:http');
  const { HostSession } = await import('../tvbox-silicon/Tools/yingxia-cli/src/session.mjs');
  const server = http.createServer((request, response) => response.end(fs.readFileSync(new URL('./bilibili.js', import.meta.url))));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = new URL(`http://127.0.0.1:${server.address().port}/tvbox.json`);
  const site = { key: 'bilibili-search-check', type: 3, api: new URL('bilibili.js', origin).href, ext: { cookie: 'buvid3=stale-guest-must-not-reach-search' } };
  const host = new HostSession({ site, origin });
  try {
    for (const keyword of ['修仙', '科普']) {
      const pages = [];
      for (const pg of ['1', '2']) {
        const page = (await host.call({ wd: keyword, pg })).result;
        assert.ok(page.list.length > 0, keyword + ' page ' + pg);
        assert.equal(page.page, Number(pg));
        assert.ok(page.pagecount > 1);
        assert.ok(page.list.every(v => /^BV[0-9A-Za-z]{10}$/.test(v.vod_id) && v.vod_name && /^https:/.test(v.vod_pic)));
        pages.push(page.list.map(v => v.vod_id));
        console.log(`PASS Mac source runtime: ${keyword} page ${pg}, ${page.list.length} videos`);
      }
      assert.ok(pages[1].some(id => !pages[0].includes(id)), 'second page must contain new videos');
    }
  } finally {
    host.close();
    server.close();
  }
}
