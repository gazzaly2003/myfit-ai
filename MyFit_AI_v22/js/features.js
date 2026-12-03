/* Pure logic for v5 features. No DOM access, so it can be tested in Node. */
const Features = (() => {
  // Portion maths. `count` is how many portions (e.g. 3 boiled eggs = 3 portions of 1 egg).
  function portionValues(food, count) {
    const grams = Math.round(food.portionG * count * 10) / 10;
    return {
      grams,
      kcal: food.kcal * grams / 100,
      protein: food.protein * grams / 100,
      carbs: (food.carbs || 0) * grams / 100,
      fat: (food.fat || 0) * grams / 100
    };
  }

  function sumMeals(list) {
    return list.reduce((a, m) => ({
      kcal: a.kcal + (m.kcal || 0),
      protein: a.protein + (m.protein || 0),
      carbs: a.carbs + (m.carbs || 0),
      fat: a.fat + (m.fat || 0)
    }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  }

  // Calendar day key that changes at local midnight, e.g. "2026-11-12"
  function dayKey(d) {
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function shiftDay(key, n) {
    const [y, m, d] = key.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    return dayKey(dt);
  }

  // Consecutive days with at least one logged meal, counting back from today (or yesterday if today is empty)
  function streakOf(meals, today) {
    const days = new Set(meals.map(m => m.date));
    let cursor = days.has(today) ? today : shiftDay(today, -1);
    let n = 0;
    while (days.has(cursor)) { n++; cursor = shiftDay(cursor, -1); }
    return n;
  }

  // Miko's looks unlock as streaks grow
  const LOOKS = [
    { id: "classic", streak: 0 },
    { id: "golden", streak: 3 },
    { id: "sky", streak: 7 },
    { id: "moonlight", streak: 14 }
  ];
  function unlockedLooks(streak) { return LOOKS.filter(l => streak >= l.streak).map(l => l.id); }
  function nextLook(streak) { return LOOKS.find(l => l.streak > streak) || null; }

  // Weight history: { 'YYYY-MM-DD': kg }. Returns [{date, kg}] within the last `days` days, oldest first.
  function weightSeries(weights, today, days) {
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const key = shiftDay(today, -i);
      if (weights[key] != null) out.push({ date: key, kg: Number(weights[key]) });
    }
    return out;
  }

  // Change over the window in kg (last minus first), or null if fewer than two weigh-ins
  function weightChange(series) {
    if (series.length < 2) return null;
    return Math.round((series[series.length - 1].kg - series[0].kg) * 10) / 10;
  }

  // Simple moving average for a smoother trend line
  function movingAverage(series, window = 3) {
    return series.map((p, i) => {
      const slice = series.slice(Math.max(0, i - window + 1), i + 1);
      return { date: p.date, kg: slice.reduce((a, s) => a + s.kg, 0) / slice.length };
    });
  }

  // Sri Lankan dishes suggested for a meal, using what is left of the day's targets.
  // Picks foods whose portion fits the calories left and adds the most protein.
  function suggestFoods(FOOD_DB, { kcalLeft, proteinLeft, meal, limit = 3 }) {
    const budget = Math.max(0, kcalLeft);
    const preferred = {
      breakfast: ["egg_hopper", "string_hoppers", "pittu", "roti", "kadala", "dhal", "egg_boiled", "milk_tea", "oats", "banana"],
      lunch: ["rice_white", "rice_red", "rice_curry", "chicken_curry", "fish_curry", "dhal", "veg_curry", "jackfruit_curry", "prawn_curry", "beef_curry", "kottu"],
      dinner: ["roti", "string_hoppers", "chicken_curry", "fish_curry", "dhal", "veg_curry", "kottu", "rice_red", "egg_boiled", "chicken_breast"],
      snack: ["banana", "apple", "mango", "papaya", "yogurt", "peanuts", "almonds", "vadai", "coconut_water", "milk"]
    }[meal] || [];
    const pool = preferred.map(id => FOOD_DB.find(f => f.id === id)).filter(Boolean);
    const scored = pool.map(food => {
      // Pick a sensible number of portions for this meal: up to 1, 2 or 3, within the budget
      const perPortion = portionValues(food, 1);
      let count = 1;
      if (perPortion.kcal > 0 && perPortion.kcal * 0.5 <= budget) count = 1;
      const v = portionValues(food, count);
      const fits = v.kcal <= budget;
      const proteinScore = proteinLeft > 0 ? Math.min(v.protein, proteinLeft) / proteinLeft : 0;
      const kcalScore = fits ? 1 - Math.abs(budget - v.kcal) / Math.max(budget, 1) : -1;
      return { food, count, kcal: v.kcal, protein: v.protein, score: (fits ? 1 : 0) * 2 + kcalScore + proteinScore };
    });
    return scored.filter(s => s.kcal > 0 && s.kcal <= budget).sort((a, b) => b.score - a.score).slice(0, limit);
  }

  // CSV export of meals and weigh-ins. Quoting follows RFC 4180.
  function toCSV(meals, weights) {
    const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const lines = ["date,type,food,grams,kcal,protein_g,carbs_g,fat_g"];
    meals.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach(m => {
      lines.push([m.date, m.type, q(m.name), m.grams || 0, Math.round(m.kcal), round1(m.protein), round1(m.carbs || 0), round1(m.fat || 0)].join(","));
    });
    lines.push("");
    lines.push("date,weight_kg");
    Object.keys(weights).sort().forEach(d => lines.push(`${d},${weights[d]}`));
    return lines.join("\n");
  }

  function round1(x) { return Math.round(x * 10) / 10; }

  // Next-day target: yesterday's gap from the target moves today's target, capped, never below the floor.
  // Ate more than target -> lower today; ate less -> higher today. Gaps under 50 kcal are ignored as noise.
  // Stateless: it always compares yesterday with the base target, so changes do not stack up.
  function adjustedTarget({ base, yesterdayKcal, loggedYesterday, floor, cap = 200, deadband = 50 }) {
    if (!loggedYesterday || yesterdayKcal == null) return base;
    let diff = yesterdayKcal - base;
    if (Math.abs(diff) < deadband) diff = 0;
    const shift = Math.max(-cap, Math.min(cap, diff));
    return Math.round(Math.max(floor, base - shift));
  }


  // Verdict for one food: "limit" when it is a big share of the day's calories or mostly fat,
  // "good" when it has real protein and is a modest portion, otherwise "ok".
  function verdictFor(item, dailyTarget) {
    const kcal = item.kcal || 0;
    const target = dailyTarget || 2000;
    const fatShare = kcal > 0 ? (item.fat || 0) * 9 / kcal : 0;
    if (kcal >= 0.35 * target || (kcal >= 400 && fatShare >= 0.5)) return "limit";
    if ((item.protein || 0) >= 15 && kcal <= 0.3 * target) return "good";
    return "ok";
  }

  // Clean up the scan service's answer: numbers only, short text, kcal worked out from the macros if missing
  function parseScan(raw) {
    const list = raw && Array.isArray(raw.items) ? raw.items : [];
    const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0; };
    return list.slice(0, 12).map(x => {
      const carbs = num(x.carbs), protein = num(x.protein), fat = num(x.fat);
      let kcal = num(x.kcal);
      if (!kcal) kcal = Math.round(carbs * 4 + protein * 4 + fat * 9);
      return {
        name: String(x.name || "Food").slice(0, 60),
        brand: String(x.brand || "").slice(0, 40),
        grams: num(x.grams), kcal, carbs, protein, fat,
        vitamins: String(x.vitamins || "").slice(0, 120)
      };
    }).filter(x => x.kcal > 0);
  }


  // How full the cat looks: 0 = fit, 1 = fullest. Losing weight: fullest at the start, fit at the goal.
  // Gaining: a neutral healthy shape that fills out a little toward the goal. Missing data gives the middle.
  function bodyShape({ startKg, currentKg, goalKg }) {
    const clamp01 = v => Math.max(0, Math.min(1, v));
    if (!(startKg > 0) || !(currentKg > 0) || !(goalKg > 0)) return 0.5;
    if (goalKg < startKg) return clamp01((currentKg - goalKg) / (startKg - goalKg));
    const along = goalKg === startKg ? 0 : (currentKg - startKg) / (goalKg - startKg);
    return clamp01(0.35 + 0.4 * along);
  }

  return {
    bodyShape,
    verdictFor, parseScan,
    adjustedTarget, portionValues, sumMeals, dayKey, shiftDay, streakOf, LOOKS, unlockedLooks, nextLook,
    weightSeries, weightChange, movingAverage, suggestFoods, toCSV
  };
})();

if (typeof module !== "undefined") module.exports = { Features };
