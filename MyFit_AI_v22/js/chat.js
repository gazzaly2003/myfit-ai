/* Miko's offline chat brain. Simple keyword intents in English, Sinhala and Tamil,
   plus optional voice input (speech recognition) and voice output (speech synthesis). */
const MikoChat = (() => {
  const INTENTS = [
    { id: "thanks", re: /thank|thanks|ස්තූතියි|ස්තුතියි|நன்றி|நன்ரி/i },
    { id: "sad", re: /sad|tired|stress|lazy|cry|දුක|වෙහෙස|மனவருத்தம|சோர்வு|கவலை/i },
    { id: "bmi", re: /bmi|බීඑම්අයි|பிஎம்ஐ/i },
    { id: "protein", re: /protein|ප්‍රෝටීන්|புரத/i },
    { id: "calories", re: /calor|kcal|කැලරි|கலோரி/i },
    { id: "plan", re: /plan|diet|weight|fat|සැලැස්ම|ආහාර වේලක්|திட்டம்|உணவுத்|எடை/i },
    { id: "scan", re: /scan|photo|picture|camera|ස්කෑන්|ඡායාරූප|ஸ்கேன்|படம்/i },
    { id: "help", re: /help|උදව්|உதவி/i },
    { id: "hi", re: /\b(hi|hello|hey)\b|හෙලෝ|ආයුබෝවන්|හායි|வணக்கம்|ஹாய்/i }
  ];

  function intentOf(text) {
    const q = (text || "").trim();
    for (const it of INTENTS) if (it.re.test(q)) return it.id;
    return "default";
  }

  // Build a reply for the user's message
  function reply(text, lang, ctx) {
    const id = intentOf(text);
    const totals = ctx.totals;           // { kcal, protein }
    const target = ctx.calorieTarget;
    const pTarget = ctx.proteinTarget;
    const T = (k, v) => tr(lang, k, v);
    switch (id) {
      case "hi": return T("hi_reply");
      case "calories": return T("calories_reply", { kcal: Math.round(totals.kcal), left: Math.round(Math.max(0, target - totals.kcal)) });
      case "protein": return T("protein_reply", { p: Math.round(totals.protein), t: pTarget });
      case "bmi": return T("bmi_reply");
      case "plan": return T("plan_reply");
      case "scan": return T("scan_reply");
      case "thanks": return T("thanks_reply");
      case "sad": return T("sad_reply");
      case "help": return T("help_reply");
      default: return T("default_reply");
    }
  }

  // Is a food risky for the diet? (high calories or deep-fried / fast food)
  function isHighCalorie(kcal, category) {
    return kcal >= 600 || category === "fast";
  }

  // ----- Voice output -----
  const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;
  // onWord(charIndex) is called as each word is spoken; onEnd() when the voice finishes.
  // Emoji are replaced by spaces of the same length, so character positions match the text on screen.
  // Pick the most natural voice the device has: Samantha on iPhone/Mac, natural voices elsewhere
  const VOICE_PREFS = [/samantha/i, /siri/i, /karen/i, /google uk english female/i, /aria|jenny|libby|sonia|natasha|ava/i, /zira/i, /google us english/i, /female/i];
  let cachedVoice = null;
  function bestVoice(lang) {
    try {
      const all = window.speechSynthesis.getVoices() || [];
      if (cachedVoice && all.indexOf(cachedVoice) !== -1) return cachedVoice;
      const want = String(SPEECH_LANG[lang] || "en-US").slice(0, 2).toLowerCase();
      const same = all.filter(v => String(v.lang || "").toLowerCase().indexOf(want) === 0);
      for (const re of VOICE_PREFS) { const v = same.find(x => re.test(x.name)); if (v) { cachedVoice = v; return v; } }
      return same[0] || null;
    } catch (e) { return null; }
  }
  try { if (canSpeak()) window.speechSynthesis.onvoiceschanged = () => { cachedVoice = null; }; } catch (e) { /* ignore */ }

  function speak(text, lang, onWord, onEnd) {
    if (!canSpeak()) return false;
    try {
      window.speechSynthesis.cancel();
      const spoken = String(text).replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, m => " ".repeat(m.length));
      const u = new SpeechSynthesisUtterance(spoken);
      u.lang = SPEECH_LANG[lang] || "en-US";
      const voice = bestVoice(lang);
      if (voice) u.voice = voice;
      u.rate = 0.95;   // a touch slower reads more softly
      u.pitch = 1.08;  // gentle, friendly pitch
      if (onWord) u.onboundary = e => { if (e.name === "word") onWord(e.charIndex); };
      if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  function stopSpeaking() {
    try { if (canSpeak()) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  }

  // ----- Voice input -----
  const RecognitionCtor = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const canListen = () => !!RecognitionCtor;
  let rec = null;
  function listen(lang, onResult, onEnd) {
    if (!canListen()) { onEnd && onEnd(); return false; }
    try {
      rec = new RecognitionCtor();
      rec.lang = SPEECH_LANG[lang] || "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = e => onResult(e.results[0][0].transcript);
      rec.onerror = () => onEnd && onEnd();
      rec.onend = () => onEnd && onEnd();
      rec.start();
      return true;
    } catch (e) { onEnd && onEnd(); return false; }
  }
  function stopListening() {
    try { rec && rec.stop(); } catch (e) { /* ignore */ }
  }

  return { intentOf, reply, isHighCalorie, speak, stopSpeaking, canSpeak, listen, stopListening, canListen };
})();

if (typeof module !== "undefined") module.exports = { MikoChat };
