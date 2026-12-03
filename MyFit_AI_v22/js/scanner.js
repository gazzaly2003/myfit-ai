/* Food photo recognition.
   Uses MobileNet (TensorFlow.js) loaded on demand. MobileNet knows general objects (banana, pizza,
   burger, plate…), not every Sri Lankan dish, so Miko shows its best guesses and you choose the right food.
   If the model cannot load, the app still works through search and manual entry. */
const FoodScanner = (() => {
  const TFJS = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
  const MOBILENET = "https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js";
  let modelPromise = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error("load failed: " + src));
      document.head.appendChild(s);
    });
  }

  function loadModel() {
    if (!modelPromise) {
      modelPromise = (async () => {
        if (typeof mobilenet === "undefined") {
          if (typeof tf === "undefined") await loadScript(TFJS);
          await loadScript(MOBILENET);
        }
        return mobilenet.load({ version: 2, alpha: 1.0 });
      })().catch(err => { modelPromise = null; throw err; });
    }
    return modelPromise;
  }

  // Map MobileNet class names onto our food ids
  function candidatesFrom(predictions) {
    const out = [];
    predictions.forEach(p => {
      const words = p.className.toLowerCase().split(",").map(s => s.trim());
      FOOD_DB.forEach(food => {
        const hit = food.labels.some(l => words.includes(l)) || words.some(w => food.labels.includes(w));
        if (hit && !out.find(o => o.id === food.id)) out.push({ id: food.id, score: p.probability });
      });
    });
    return out.slice(0, 4);
  }

  // Start loading the model before the first photo, so the scan answers quickly
  function preload() { loadModel().catch(() => {}); }

  // MobileNet works on a 224 px square, so give it one instead of the full camera photo
  function squareCrop(imgEl) {
    const c = document.createElement("canvas");
    c.width = c.height = 224;
    const w = imgEl.naturalWidth || imgEl.width, h = imgEl.naturalHeight || imgEl.height;
    const side = Math.min(w, h);
    c.getContext("2d").drawImage(imgEl, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 224, 224);
    return c;
  }

  async function classify(imgEl) {
    const model = await loadModel();
    const preds = await model.classify(squareCrop(imgEl), 5);
    return { predictions: preds, candidates: candidatesFrom(preds) };
  }

  // Read a picked file into an <img>
  function fileToImage(file) {
    // An object URL is much quicker than reading the photo into a base64 string
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  // Resize the photo for upload: a 768 px JPEG is enough for the model and keeps the request small
  function shrink(img, max = 768) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const r = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * r));
    c.height = Math.max(1, Math.round(h * r));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  }

  function enabled() { return !!(APP_CONFIG && APP_CONFIG.foodAiEndpoint); }

  // Send the photo to the scan proxy. Returns the loaded image and the foods it found, one per item.
  async function analyzeWithAI(file) {
    const img = await fileToImage(file);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(APP_CONFIG.foodAiEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: shrink(img) }),
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error("scan " + res.status);
      return { img, items: Features.parseScan(await res.json()) };
    } finally {
      clearTimeout(timer);
    }
  }

  return { loadModel, preload, classify, fileToImage, candidatesFrom, enabled, analyzeWithAI };
})();

if (typeof module !== "undefined") module.exports = { FoodScanner };
