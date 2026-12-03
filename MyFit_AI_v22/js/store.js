/* Local storage wrapper. Everything stays on this device. Every access is wrapped in try/catch.
   Entries carry their calendar date, so each day keeps its own history. "Today" is simply the entries
   whose date is today: at midnight the day is empty and yesterday stays saved. */
const Store = (() => {
  const KEY = "myfit2-state";
  const defaults = {
    lang: "en",
    profile: null,          // { sex, age, heightCm, weightKg, activity, goal, targetWeightKg, months }
    plan: null,             // last generated plan
    calorieTarget: 2000,
    proteinTarget: 120,
    waterTargetMl: 2000,
    water: {},              // { 'YYYY-MM-DD': ml }
    meals: [],              // { id, date, name, type, kcal, protein, carbs, fat, grams, foodId?, photo? }
    activity: [],           // { id, date, name, kcal }: calories burned, added to today's allowance
    basket: { meal: null, items: [] },  // foods picked for one meal, not yet saved
    favourites: [],         // food ids
    weights: {},            // { 'YYYY-MM-DD': kg }
    reminded: {},           // { 'YYYY-MM-DD:slot': true } so each reminder fires once a day
    theme: "light",         // light | dark | system
    textSize: "normal",     // normal | large
    look: "classic",        // Miko's look, unlocked by streaks
    autoAdjust: true,       // move each day's target by yesterday's surplus or deficit
    me: { name: "", photo: null },  // the user's name and a small photo, shown in greetings
    petMuted: false,
    petHidden: false
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const saved = raw ? JSON.parse(raw) : {};
      return { ...defaults, ...saved, basket: { ...defaults.basket, ...(saved.basket || {}) } };
    } catch (e) {
      return { ...defaults };
    }
  }

  let state = load();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked or full: keep in memory */ }
  }

  function todayKey(d = new Date()) {
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function dayOffset(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return todayKey(d);
  }

  function commit(patch) {
    state = { ...state, ...patch };
    save();
    return state;
  }

  return {
    get: () => state,
    set(patch) { return commit(patch); },
    todayMeals() { return state.meals.filter(m => m.date === todayKey()); },
    mealsOn(key) { return state.meals.filter(m => m.date === key); },
    addMeal(meal) {
      const entry = {
        id: Date.now() + Math.random().toString(36).slice(2, 7),
        date: todayKey(),
        carbs: 0, fat: 0,
        ...meal
      };
      commit({ meals: [...state.meals, entry] });
      return entry;
    },
    removeMeal(id) {
      commit({ meals: state.meals.filter(m => m.id !== id) });
    },
    todayTotals() {
      return this.todayMeals().reduce((a, m) => ({
        kcal: a.kcal + m.kcal,
        protein: a.protein + m.protein,
        carbs: a.carbs + (m.carbs || 0),
        fat: a.fat + (m.fat || 0)
      }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
    },
    // Calories per day for the last 7 days, oldest first
    weekKcal() {
      const days = [];
      for (let n = 6; n >= 0; n--) {
        const key = dayOffset(n);
        const kcal = state.meals.filter(m => m.date === key).reduce((a, m) => a + m.kcal, 0);
        days.push({ key, kcal });
      }
      return days;
    },
    activityOn(key) { return (state.activity || []).filter(a => a.date === key); },
    todayActivity() { return this.activityOn(todayKey()); },
    addActivity(entry) {
      const item = { id: Date.now() + Math.random().toString(36).slice(2, 7), date: todayKey(), name: "", kcal: 0, ...entry };
      commit({ activity: [...(state.activity || []), item] });
      return item;
    },
    removeActivity(id) {
      commit({ activity: (state.activity || []).filter(a => a.id !== id) });
    },
    todayWater() { return state.water[todayKey()] || 0; },
    addWater(ml) {
      const key = todayKey();
      const next = Math.max(0, (state.water[key] || 0) + ml);
      commit({ water: { ...state.water, [key]: next } });
      return next;
    },

    // Basket: foods picked for one meal, saved together with "Save meal"
    basketSet(meal, items) { commit({ basket: { meal, items } }); },
    basketClear() { commit({ basket: { meal: null, items: [] } }); },

    toggleFavourite(foodId) {
      const has = state.favourites.includes(foodId);
      commit({ favourites: has ? state.favourites.filter(id => id !== foodId) : [...state.favourites, foodId] });
      return !has;
    },

    setWeight(key, kg) {
      const weights = { ...state.weights };
      if (kg == null) delete weights[key]; else weights[key] = kg;
      commit({ weights });
    },

    // Reminders that already fired today, so each one fires once
    markReminded(slot) {
      commit({ reminded: { ...state.reminded, [`${todayKey()}:${slot}`]: true } });
    },
    wasReminded(slot) { return !!state.reminded[`${todayKey()}:${slot}`]; },

    todayKey
  };
})();

if (typeof module !== "undefined") module.exports = { Store };
