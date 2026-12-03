/* v9 strings: cloud food scan results, eat or limit verdicts, logging.
   Sinhala and Tamil were drafted and need review by a native speaker. */
Object.assign(I18N.en, {
  scan_ai_busy: "Looking at your photo…", scan_ai_done: "Found {n} foods. Check each one, then log it.",
  scan_ai_none: "I couldn't see any food in this photo. Try a closer photo in good light.",
  scan_ai_fail: "The scan is unavailable right now. Pick the food from the list instead.",
  verdict_good: "Good portion", verdict_ok: "OK in moderation", verdict_limit: "High calorie: have less",
  log_item: "Log", log_all: "Log all", ai_vitamins: "Vitamins", ai_estimate: "Estimate for the portion in the photo",
  grams_label: "Grams", grams_short: "g"
});
Object.assign(I18N.si, {
  scan_ai_busy: "ඔබේ ඡායාරූපය බලමින්…", scan_ai_done: "ආහාර {n}ක් හමු විය. සෑම එකක්ම පරීක්ෂා කර ලොග් කරන්න.",
  scan_ai_none: "මෙම ඡායාරූපයේ ආහාර දැකගත නොහැකි විය. වඩා ආලෝකවත් ළඟ ඡායාරූපයක් උත්සාහ කරන්න.",
  scan_ai_fail: "දැන් ස්කෑන් කිරීම ලබාගත නොහැක. ලැයිස්තුවෙන් ආහාරය තෝරන්න.",
  verdict_good: "හොඳ ප්‍රමාණය", verdict_ok: "සීමිතව ගත හැක", verdict_limit: "කැලරි වැඩියි: අඩුවෙන් ගන්න",
  log_item: "ලොග්", log_all: "සියල්ල ලොග්", ai_vitamins: "විටමින", ai_estimate: "ඡායාරූපයේ ඇති ප්‍රමාණය සඳහා ඇස්තමේන්තුව",
  grams_label: "ග්‍රෑම්", grams_short: "g"
});
Object.assign(I18N.ta, {
  scan_ai_busy: "உங்கள் படத்தைப் பார்க்கிறேன்…", scan_ai_done: "{n} உணவுகள் கிடைத்தன. ஒவ்வொன்றையும் சரிபார்த்துப் பதிவு செய்யுங்கள்.",
  scan_ai_none: "இந்தப் படத்தில் உணவு தெரியவில்லை. நல்ல வெளிச்சத்தில் அருகில் இருந்து மீண்டும் முயலுங்கள்.",
  scan_ai_fail: "இப்போது ஸ்கேன் கிடைக்கவில்லை. பட்டியலில் இருந்து உணவைத் தேர்ந்தெடுங்கள்.",
  verdict_good: "நல்ல அளவு", verdict_ok: "மிதமாக ஏற்கத்தக்கது", verdict_limit: "அதிக கலோரி: குறைவாக எடுங்கள்",
  log_item: "பதிவு", log_all: "அனைத்தும் பதிவு", ai_vitamins: "வைட்டமின்கள்", ai_estimate: "படத்தில் உள்ள அளவுக்கான மதிப்பீடு",
  grams_label: "கிராம்", grams_short: "g"
});

// Photo recognition message: it no longer blames the internet, since the on-device model can't identify most foods
Object.assign(I18N.en, { scan_unavailable: "Photo recognition isn't available right now. Search for the food or pick it below." });
Object.assign(I18N.si, { scan_unavailable: "ඡායාරූප හඳුනාගැනීම දැන් ලබා ගත නොහැක. ආහාරය සොයන්න හෝ පහතින් තෝරන්න." });
Object.assign(I18N.ta, { scan_unavailable: "படம் அடையாளம் காணுதல் இப்போது கிடைக்கவில்லை. உணவைத் தேடுங்கள் அல்லது கீழே தேர்ந்தெடுங்கள்." });
