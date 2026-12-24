// Adapter cho mọi API tương thích OpenAI
const headers = k => ({ 'Content-Type': 'application/json', ...(k && { Authorization: `Bearer ${k}` }) });
const url = (p, path) => p.base.replace(/\/+$/, '') + path;
const explain = s => ({ 401: 'Sai hoặc thiếu API Key', 403: 'Bị từ chối truy cập', 404: 'Sai endpoint hoặc model không tồn tại', 429: 'Hết hạn mức hoặc gửi quá nhanh' }[s] || `Máy chủ AI báo lỗi ${s}`);

export async function listModels(p, key) {
  const r = await fetch(url(p, '/models'), { headers: headers(key), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(explain(r.status));
  return ((await r.json()).data || []).map(m => m.id);
}

export async function streamChat(p, key, messages, ctrl, onText) {
  let timer;
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort('timeout'), 60000); };
  try {
    let r;
    for (let i = 0; i < 2; i++) {
      arm();
      r = await fetch(url(p, '/chat/completions'), { method: 'POST', headers: headers(key), signal: ctrl.signal, body: JSON.stringify({ model: p.model, messages, stream: true }) });
      if (![502, 503].includes(r.status) || i) break;
      await new Promise(ok => setTimeout(ok, 1500));
    }
    if (!r.ok) throw new Error(explain(r.status));
    if (!r.headers.get('content-type')?.includes('event-stream'))
      return onText((await r.json()).choices?.[0]?.message?.content || '');
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      arm();
      const lines = (buf + value).split('\n');
      buf = lines.pop();
      for (const l of lines) {
        const d = l.startsWith('data:') && l.slice(5).trim();
        if (!d || d === '[DONE]') continue;
        const j = JSON.parse(d);
        if (j.error) throw new Error(j.error.message);
        onText(j.choices?.[0]?.delta?.content || '');
      }
    }
  } finally { clearTimeout(timer); }
}
