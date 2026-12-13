const $ = id => document.getElementById(id);
const state = { aid: null, mode: '3', cursor: null, ended: false, loading: false, generation: 0, seen: new Set() };
async function api(path, params) {
  const response = await fetch('/api/' + path + '?' + new URLSearchParams(params), { credentials: 'omit', signal: AbortSignal.timeout(20000) });
  const json = await response.json();
  if (!response.ok || json.error) throw new Error(json.error || '请求失败，请重试');
  return json.data;
}
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function date(seconds) { return seconds ? new Date(seconds * 1000).toLocaleDateString('zh-CN') : ''; }
function replyRow(reply) {
  const row = el('div', 'reply');
  row.append(el('p', 'name', reply.member?.uname || '匿名用户'), el('p', 'message', reply.content?.message || ''), el('span', 'date', date(reply.ctime) + ' · 赞 ' + (Number(reply.like) || 0)));
  return row;
}
function commentRow(comment, generation) {
  const row = el('article', 'comment');
  row.dataset.id = String(comment.rpid);
  const face = el('img', 'avatar');
  face.alt = ''; face.loading = 'lazy'; face.referrerPolicy = 'no-referrer';
  const avatar = String(comment.member?.avatar || '').replace(/^http:/, 'https:');
  if (/^https:\/\/[^/]+\.hdslb\.com\//.test(avatar)) face.src = avatar;
  const content = el('div');
  content.append(el('p', 'name', comment.member?.uname || '匿名用户'), el('span', 'date', date(comment.ctime)), el('p', 'message', comment.content?.message || ''));
  const meta = el('div', 'meta');
  meta.append(el('span', '', '赞 ' + (Number(comment.like) || 0)), el('span', '', (Number(comment.rcount) || 0) + ' 条回复'));
  content.append(meta);
  if (comment.rcount > 0) {
    const box = el('div', 'replies');
    const replies = el('div');
    (comment.replies || []).forEach(reply => replies.append(replyRow(reply)));
    const button = el('button', 'reply-button', `查看全部 ${comment.rcount} 条回复`);
    let page = 0;
    const known = new Set();
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await api('replies', { aid: state.aid, root: comment.rpid, page: page + 1 });
        if (generation !== state.generation) return;
        if (page === 0) replies.replaceChildren();
        page++;
        for (const reply of result.replies || []) {
          if (known.has(String(reply.rpid))) continue;
          known.add(String(reply.rpid)); replies.append(replyRow(reply));
        }
        button.hidden = page * 20 >= Number(result.page?.count || 0) || !result.replies?.length;
        button.textContent = '加载更多回复';
      } catch (error) { button.textContent = error.message + ' · 点击重试'; }
      finally { button.disabled = false; }
    };
    box.append(replies, button); content.append(box);
  }
  row.append(face, content);
  return row;
}
async function loadComments() {
  if (state.loading || state.ended || !state.aid) return;
  const generation = state.generation;
  const first = state.cursor == null;
  state.loading = true; $('more').disabled = true; $('status').textContent = '正在读取评论…';
  try {
    const result = await api('comments', { aid: state.aid, mode: state.mode, ...(first ? {} : { cursor: state.cursor }) });
    if (generation !== state.generation) return;
    const rows = [...(first ? result.top_replies || [] : []), ...(result.replies || [])];
    for (const comment of rows) {
      const id = String(comment.rpid);
      if (state.seen.has(id)) continue;
      state.seen.add(id); $('comments').append(commentRow(comment, generation));
    }
    const next = result.cursor?.next;
    state.ended = !!result.cursor?.is_end || !rows.length || next == null || String(next) === String(state.cursor);
    state.cursor = next;
    $('comment-count').textContent = '评论（' + (result.cursor?.all_count ?? state.seen.size).toLocaleString('zh-CN') + '）';
    $('status').textContent = state.ended ? `已加载 ${state.seen.size} 条 · 已到接口返回末尾` : `已加载 ${state.seen.size} 条`;
    $('more').textContent = '加载更多评论';
    $('more').hidden = state.ended;
  } catch (error) {
    if (generation !== state.generation) return;
    $('status').textContent = error.message; $('more').hidden = false; $('more').textContent = '重试读取评论';
  } finally {
    if (generation === state.generation) { state.loading = false; $('more').disabled = false; }
  }
}
function reset() {
  state.generation++; state.cursor = null; state.ended = false; state.loading = false; state.seen.clear();
  $('comments').replaceChildren(); $('more').hidden = true;
  $('hot').setAttribute('aria-pressed', String(state.mode === '3'));
  $('newest').setAttribute('aria-pressed', String(state.mode === '2'));
}
async function openVideo(value) {
  const bvid = String(value).match(/BV[0-9A-Za-z]{10}/)?.[0];
  if (!bvid) { $('status').textContent = '请输入有效的 BV 号或视频链接'; return; }
  state.aid = null; reset();
  const generation = state.generation;
  $('video-id').value = bvid; $('video-title').textContent = bvid; $('comment-count').textContent = '评论'; $('status').textContent = '正在读取视频…';
  try {
    const video = await api('video', { bvid });
    if (generation !== state.generation) return;
    state.aid = video.aid; $('video-title').textContent = video.title || bvid;
    history.replaceState(null, '', '?bvid=' + bvid);
    await loadComments();
  } catch (error) { if (generation === state.generation) $('status').textContent = error.message + ' · 请再次点击查看评论'; }
}
$('video-form').onsubmit = event => { event.preventDefault(); openVideo($('video-id').value); };
$('more').onclick = loadComments;
for (const [id, mode] of [['hot', '3'], ['newest', '2']]) {
  $(id).onclick = () => { if (state.mode === mode) return; state.mode = mode; reset(); loadComments(); };
}
const initial = new URLSearchParams(location.search).get('bvid');
if (initial) openVideo(initial);
