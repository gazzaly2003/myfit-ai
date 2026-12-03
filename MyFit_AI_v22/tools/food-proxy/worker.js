// Food-scan proxy for MyFit AI. Runs on Cloudflare Workers (free plan).
// It keeps the Gemini API key secret, receives one resized photo from the app, and returns the foods
// in it as JSON: { items: [{ name, brand, grams, kcal, carbs, protein, fat, vitamins }] }.
//
// Settings (set in the Cloudflare dashboard or with wrangler):
//   GEMINI_API_KEY   secret, from Google AI Studio
//   ALLOWED_ORIGIN   the address your app is hosted on, e.g. https://myfit.netlify.app
//   GEMINI_MODEL     optional; defaults to gemini-3.5-flash-lite

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_IMAGE_CHARS = 1500000; // about 1.1 MB of JPEG

const PROMPT = `You are a nutrition assistant. Look at this photo of food or a meal.
List every separate food or dish you can see. For a bowl, list each item on its own (for example rice, chicken curry, salad).
For a branded item such as a Domino's pizza slice, give the item and the brand.
For each item, estimate the portion visible in the photo and its nutrition for that portion:
grams, kcal, carbs (g), protein (g), fat (g), and a short phrase naming the main vitamins or minerals it provides.
Reply only with JSON in this form: {"items":[{"name":"","brand":"","grams":0,"kcal":0,"carbs":0,"protein":0,"fat":0,"vitamins":""}]}
If there is no food in the photo, reply {"items":[]}.`;

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGIN || "";
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": allowed,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return json({ error: "POST only" }, 405, cors);
    if (!allowed || origin !== allowed) return json({ error: "origin not allowed" }, 403, cors);
    if (!env.GEMINI_API_KEY) return json({ error: "server not configured" }, 500, cors);

    let body;
    try { body = await request.json(); } catch (e) { return json({ error: "bad json" }, 400, cors); }
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(body.image || "");
    if (!m) return json({ error: "send a jpeg, png or webp data URL" }, 400, cors);
    if (m[2].length > MAX_IMAGE_CHARS) return json({ error: "photo too large" }, 413, cors);

    const model = env.GEMINI_MODEL || DEFAULT_MODEL;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: m[1], data: m[2] } }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
      })
    });
    if (!res.ok) return json({ error: "model error " + res.status }, 502, cors);

    const data = await res.json();
    const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
      && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text;
    let parsed;
    try { parsed = JSON.parse(text || "{}"); } catch (e) { parsed = { items: [] }; }
    return json({ items: Array.isArray(parsed.items) ? parsed.items : [] }, 200, cors);
  }
};
