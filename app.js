import { streamChat, listModels } from './provider.js';
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

const MODES = {
  'Đa năng': 'Trả lời đúng trọng tâm, tự nhiên, thân thiện.',
  'Lập trình': 'Bạn là trợ lý lập trình: viết code đầy đủ, giải thích lỗi và cách sửa.',
  'Sáng tạo': 'Bạn là trợ lý sáng tạo: truyện, ý tưởng, nhân vật, game.',
  'Học tập': 'Bạn là gia sư: giải thích từng bước, có thể đặt câu hỏi kiểm tra.',
  'Nghiên cứu': 'Phân tích và so sánh có cấu trúc. Bạn không có công cụ tìm web; không bịa nguồn.'
};
let chats = load('tf_chats', []);
let st = load('tf_set', { providers: [{ id: 'p1', name: 'Mặc định', base: '', model: '' }], cur: 'p1', mode: 'Đa năng', custom: '', theme: 'dark' });
let chat = chats[0], busy = null, files = [];

function save() {
  try { localStorage.setItem('tf_chats', JSON.stringify(chats)); localStorage.setItem('tf_set', JSON.stringify(st)); }
  catch { alert('Bộ nhớ trình duyệt đã đầy. Hãy xuất rồi xóa bớt lịch sử.'); }
}
const prov = () => st.providers.find(p => p.id === st.cur) || st.providers[0];
const key = () => sessionStorage.getItem('tf_key_' + prov().id) || '';
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
function btn(text, fn, cls) { const b = el('button', cls, text); b.onclick = fn; return b; }

function md(node, text) {
  if (!window.marked || !window.DOMPurify) return void (node.textContent = text);
  node.innerHTML = DOMPurify.sanitize(marked.parse(text), { FORBID_TAGS: ['img', 'style', 'form', 'input'], FORBID_ATTR: ['style'] });
  node.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  node.querySelectorAll('pre').forEach(pre => {
    const code = pre.textContent;
    window.hljs?.highlightElement(pre.firstElementChild || pre);
    pre.after(btn('Sao chép code', () => navigator.clipboard.writeText(code)));
  });
}

function drawList() {
  const q = $('search').value.toLowerCase();
  const shown = chats.filter(c => (c.title + c.msgs.map(m => m.content).join(' ')).toLowerCase().includes(q)).sort((a, b) => !!b.pin - !!a.pin);
  $('list').replaceChildren(...shown.map(c => {
    const row = el('div', 'item' + (c === chat ? ' on' : ''));
    row.append(
      btn((c.pin ? '📌 ' : '') + c.title, () => { chat = c; document.body.classList.remove('open'); draw(); }, 'title'),
      btn(c.pin ? 'Bỏ ghim' : 'Ghim', () => { c.pin = !c.pin; save(); drawList(); }),
      btn('Sửa', () => { const t = prompt('Tên mới', c.title)?.trim(); if (t) { c.title = t; save(); drawList(); } }),
      btn('Xóa', () => { if (!confirm(`Xóa “${c.title}”?`)) return; if (busy?.chat === c) busy.abort(); chats = chats.filter(x => x !== c); if (chat === c) chat = chats[0]; save(); draw(); }));
    return row;
  }));
}

function draw() {
  drawList();
  $('send').textContent = busy ? 'Dừng' : 'Gửi';
  if (!chat?.msgs.length) {
    const h = el('div', 'hero');
    h.append(el('h1', '', 'Beyond intelligence. Beyond limits.'), el('p', '', prov().base ? 'Chọn chế độ rồi nhập câu hỏi.' : 'Bắt đầu: mở Cài đặt và thêm API Base URL, model, khóa truy cập.'));
    return $('msgs').replaceChildren(h);
  }
  $('msgs').replaceChildren(...chat.msgs.map((m, i) => {
    const box = el('article', 'msg ' + m.role), body = el('div', 'body'), acts = el('div', 'acts');
    if (m.role === 'user') body.textContent = m.content + (m.files?.map(f => `\n[Tệp: ${f.name}]`).join('') || '');
    else md(body, m.content);
    if (busy?.msg === m) body.classList.add('thinking');
    else {
      acts.append(btn('Sao chép', () => navigator.clipboard.writeText(m.content)));
      if (m.role === 'user') acts.append(btn('Chỉnh sửa', () => {
        if (busy) return;
        const t = prompt('Sửa tin nhắn (các tin sau sẽ bị thay thế)', m.content)?.trim();
        if (t) { m.content = t; chat.msgs.length = i + 1; reply(); }
      }));
      else if (i === chat.msgs.length - 1) acts.append(btn('Tạo lại', () => { if (!busy) { chat.msgs.pop(); reply(); } }));
      acts.append(btn('Xóa', () => { if (!busy) { chat.msgs.splice(i, 1); save(); draw(); } }));
    }
    box.append(body, acts);
    return box;
  }));
}

async function reply() {
  const c = chat, p = prov();
  const history = c.msgs.map(m => ({ role: m.role, content: m.content + (m.files?.map(f => `\n\n--- Tệp ${f.name} ---\n${f.text}`).join('') || '') }));
  // Giới hạn ngữ cảnh: giữ các tin gần nhất (khoảng 60.000 ký tự)
  let size = history.reduce((n, m) => n + m.content.length, 0);
  while (size > 60000 && history.length > 1) size -= history.shift().content.length;
  const msg = { role: 'assistant', content: '' };
  c.msgs.push(msg);
  const ctrl = busy = new AbortController();
  Object.assign(ctrl, { chat: c, msg });
  draw();
  let last = 0;
  try {
    const system = `Bạn là TitanFire. ${MODES[st.mode]} Trả lời bằng ngôn ngữ của người dùng; nói rõ khi không biết. ${st.custom}`;
    await streamChat(p, key(), [{ role: 'system', content: system }, ...history], ctrl, t => {
      msg.content += t;
      if (chat === c && Date.now() - last > 80) {
        const s = $('msgs'), stick = s.scrollHeight - s.scrollTop - s.clientHeight < 120;
        draw(); if (stick) s.scrollTop = s.scrollHeight; last = Date.now();
      }
    });
    $('status').textContent = 'Đã kết nối';
  } catch (e) {
    if (!ctrl.signal.aborted || ctrl.signal.reason === 'timeout') {
      msg.content += `\n\n> Lỗi: ${ctrl.signal.reason === 'timeout' ? 'quá thời gian chờ' : e.message}. Kiểm tra Cài đặt rồi bấm “Tạo lại”.`;
      $('status').textContent = 'Lỗi kết nối';
    }
  }
  if (!msg.content) msg.content = '_Đã dừng._';
  busy = null; save(); draw();
}

function send() {
  const text = $('input').value.trim();
  if (!text && !files.length) return;
  if (!prov().base || !prov().model) return openSettings();
  if (!chat) { chat = { id: uid(), title: (text || files[0].name).slice(0, 40), msgs: [] }; chats.unshift(chat); }
  chat.msgs.push({ role: 'user', content: text, files });
  files = []; $('chips').textContent = ''; $('input').value = ''; $('input').style.height = 'auto';
  reply().then(() => {});
  $('msgs').scrollTop = $('msgs').scrollHeight;
}

function fill() {
  for (const s of [$('prov'), $('sProv')]) {
    s.replaceChildren(...st.providers.map(p => new Option(p.model ? `${p.name}: ${p.model}` : p.name, p.id)));
    s.value = prov().id;
  }
  const p = prov();
  $('pName').value = p.name; $('pBase').value = p.base; $('pModel').value = p.model;
  $('pKey').value = ''; $('pKey').placeholder = key() ? 'Đã lưu, nhập để thay' : '';
}
function openSettings() { fill(); $('custom').value = st.custom; $('set').showModal(); }
function saveProvider() {
  const p = prov(), base = $('pBase').value.trim();
  if (base && !/^https:\/\/|^http:\/\/localhost/.test(base)) { $('note').textContent = 'Base URL phải bắt đầu bằng https://'; return false; }
  Object.assign(p, { name: $('pName').value.trim() || 'Không tên', base, model: $('pModel').value.trim() });
  if ($('pKey').value) sessionStorage.setItem('tf_key_' + p.id, $('pKey').value.trim());
  save(); fill(); $('note').textContent = 'Đã lưu.'; return true;
}

$('pSave').onclick = saveProvider;
$('pTest').onclick = async () => {
  if (!saveProvider()) return;
  $('note').textContent = 'Đang kiểm tra…';
  try {
    const ids = await listModels(prov(), key());
    $('models').replaceChildren(...ids.map(i => new Option(i)));
    $('note').textContent = `Kết nối được, ${ids.length} model.`; $('status').textContent = 'Đã kết nối';
  } catch (e) { $('note').textContent = 'Không kết nối được: ' + e.message; $('status').textContent = 'Lỗi kết nối'; }
};
$('pAdd').onclick = () => { const id = uid(); st.providers.push({ id, name: 'Nhà cung cấp mới', base: '', model: '' }); st.cur = id; save(); fill(); };
$('pKeyDel').onclick = () => { sessionStorage.removeItem('tf_key_' + prov().id); fill(); $('note').textContent = 'Đã xóa khóa.'; };
$('pDel').onclick = () => {
  if (st.providers.length < 2 || !confirm('Xóa nhà cung cấp này?')) return;
  sessionStorage.removeItem('tf_key_' + prov().id);
  st.providers = st.providers.filter(p => p.id !== st.cur); st.cur = st.providers[0].id; save(); fill();
};
$('prov').onchange = $('sProv').onchange = e => { st.cur = e.target.value; save(); fill(); };
$('mode').replaceChildren(...Object.keys(MODES).map(m => new Option(m)));
$('mode').value = st.mode;
$('mode').onchange = e => { st.mode = e.target.value; save(); };
$('custom').onchange = e => { st.custom = e.target.value; save(); };
$('theme').onclick = () => { st.theme = st.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = st.theme; save(); };
$('exp').onclick = () => {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(chats)], { type: 'application/json' }));
  a.download = 'titanfire-history.json'; a.click();
};
$('imp').onclick = () => $('impFile').click();
$('impFile').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!data.every(c => typeof c.title === 'string' && c.msgs.every(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string'))) throw 0;
    chats = [...data.map(c => ({ ...c, id: uid() })), ...chats]; save(); draw(); $('note').textContent = 'Đã nhập lịch sử.';
  } catch { $('note').textContent = 'Tệp không đúng định dạng.'; }
  e.target.value = '';
};
$('wipe').onclick = () => { if (confirm('Xóa toàn bộ lịch sử?')) { busy?.abort(); chats = []; chat = undefined; save(); draw(); } };
$('attach').onclick = () => $('file').click();
$('file').onchange = async e => {
  for (const f of e.target.files) {
    if (f.size > 100000) { alert(`${f.name} lớn hơn 100 KB.`); continue; }
    const item = { name: f.name, text: await f.text() };
    files.push(item);
    const chip = btn(`${f.name} (${Math.ceil(f.size / 1024)} KB) ✕`, () => { files = files.filter(x => x !== item); chip.remove(); });
    $('chips').append(chip);
  }
  e.target.value = '';
};
$('send').onclick = () => busy ? busy.abort() : send();
$('input').oninput = e => { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; };
$('input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) send(); } };
$('new').onclick = () => { chat = undefined; document.body.classList.remove('open'); draw(); $('input').focus(); };
$('search').oninput = drawList;
$('openSet').onclick = openSettings;
$('close').onclick = () => $('set').close();
$('set').onclose = () => draw();
$('menu').onclick = () => document.body.classList.add('open');
$('shade').onclick = () => document.body.classList.remove('open');
// Giữ thanh nhập phía trên bàn phím iOS
window.visualViewport?.addEventListener('resize', () => { document.body.style.height = visualViewport.height + 'px'; });
document.documentElement.dataset.theme = st.theme;
fill(); draw();
