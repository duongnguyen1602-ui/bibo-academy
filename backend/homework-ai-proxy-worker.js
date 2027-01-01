/**
 * Bibo Academy — AI Homework Tutor Backend Proxy (Cloudflare Worker)
 * -------------------------------------------------------------------
 * Bảo mật tuyệt đối: GEMINI_API_KEY được lưu trong Cloudflare Worker Secrets
 * (wrangler secret put GEMINI_API_KEY), KHÔNG BAO GIỜ nhúng vào frontend hay GitHub Pages.
 *
 * Triển khai nhanh:
 *   1. wrangler init bibo-hw-proxy (chọn Worker JS)
 *   2. Copy tệp này vào src/index.js
 *   3. wrangler secret put GEMINI_API_KEY
 *   4. wrangler deploy
 *   5. Dán URL Worker vào: Bibo Academy -> Cổng Phụ Huynh -> Góc Bài Tập -> Cấu hình AI Vision (Proxy).
 */

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_BYTES = 14 * 1024 * 1024; // ~10MB ảnh gốc

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8'
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), { status: 405, headers: corsHeaders(origin) });
    }
    if (!env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: 'Server missing GEMINI_API_KEY secret' }), { status: 500, headers: corsHeaders(origin) });
    }

    try {
      const body = await request.json();
      const { pageNum = 1, mimeType, imageBase64, prompt, model = 'gemini-3.5-flash-lite' } = body || {};
      if (!ALLOWED_MIMES.has(mimeType) || typeof imageBase64 !== 'string' || !imageBase64.length) {
        return new Response(JSON.stringify({ error: 'Invalid image payload or MIME type' }), { status: 400, headers: corsHeaders(origin) });
      }
      if (imageBase64.length > MAX_BASE64_BYTES) {
        return new Response(JSON.stringify({ error: 'Image exceeds 10MB limit' }), { status: 413, headers: corsHeaders(origin) });
      }

      const normModel = (!model || /^gemini-(?:1\.5|2\.0|2\.5)/i.test(model) || !/^[a-z0-9._-]+$/i.test(model))
        ? 'gemini-3.5-flash-lite' : model;
      const models = Array.from(new Set([normModel, 'gemini-3.5-flash-lite', 'gemini-helium', 'gemini-3.1-flash-lite']));
      const promptStr = String(prompt || `Phân tích bài tập trang ${pageNum} trả về JSON cấu trúc.`);

      let rawText = '';
      let lastErr = '';
      for (const mName of models) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        const upstream = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { text: promptStr },
                { inline_data: { mime_type: mimeType, data: imageBase64 } }
              ]
            }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          })
        });
        if (upstream.ok) {
          const data = await upstream.json();
          rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (rawText) break;
        } else {
          const errText = await upstream.text().catch(() => '');
          lastErr = `HTTP ${upstream.status}: ${errText.slice(0, 180)}`;
          if (upstream.status !== 404 && upstream.status !== 429 && upstream.status !== 503) break;
        }
      }

      if (!rawText) {
        return new Response(JSON.stringify({ error: `Upstream AI error`, detail: lastErr }), {
          status: 502, headers: corsHeaders(origin)
        });
      }

      const parsed = JSON.parse(rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
      return new Response(JSON.stringify({ ok: true, pageNum, result: parsed }), {
        status: 200, headers: corsHeaders(origin)
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || 'Proxy processing failed' }), {
        status: 500, headers: corsHeaders(origin)
      });
    }
  }
};
