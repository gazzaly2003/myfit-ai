/* MyFit AI v5 controller. Every button and tab does something; see docs/DESIGN_SYSTEM.md for the look.
   Key ideas:
   - A meal is built in a basket: pick several foods with counts, then "Save meal".
   - Each entry carries its date, so each day keeps its own history. At midnight the day view empties
     and yesterday stays saved.
   - Miko walks, perches and naps around the screen (see pet.js). */
(function () {
  const $ = id => document.getElementById(id);
  const MEALS = ["breakfast", "lunch", "dinner", "snack"];
  const MEAL_ICON = { breakfast: "sun", lunch: "flame", dinner: "moon", snack: "apple" };
  const WATER_STEP = 250;
  const FOOD_BY_ID = id => FOOD_DB.find(f => f.id === id);

  let S = Store.get();
  let lang = S.lang || "en";
  const T = (k, v) => tr(lang, k, v);
  const foodName = f => f.name[lang] || f.name.en;
  const portionName = f => f.portion[lang] || f.portion.en;
  const round1 = x => Math.round(x * 10) / 10;
  const fmt = n => Math.round(n).toLocaleString();
  const countLabel = n => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  // "1 breast" for one, "3 × 1 egg" for more
  const qtyText = (n, portion) => (n === 1 ? portion : `${countLabel(n)} × ${portion}`);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => Store.todayKey();

  let dlg = { food: null, count: 1, custom: false, photo: null };
  let pendingMeal = null;
  let range = 7;
  let activeTab = "home";
  let mealDialogKey = null;
  let confirmAction = null;
  let voiceOn = !S.petMuted;
  let currentDay = today();
  let scanPhoto = null;
  let lastUnlocked = [];

  /* ---------- text, dates and display ---------- */
  function applyDates() {
    $("dateLine").textContent = new Intl.DateTimeFormat(LANG_LOCALE[lang], { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  }

  function applyI18n() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = T(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = T(el.dataset.i18nPh); });
    document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", T(el.dataset.i18nAria)); });
    document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });
    $("langSelect").value = lang;
    applyDates();
    updateVoiceIcons();
    updateTitle();
    renderLookOptions();
    updateThemeButtons();
    updateNotifyStatus();
  }

  // Theme and text size live on <html> so the CSS can respond to them
  function applyDisplay() {
    const root = document.documentElement;
    if (S.theme === "light" || S.theme === "dark") root.dataset.theme = S.theme;
    else delete root.dataset.theme;
    root.dataset.text = S.textSize === "large" ? "large" : "normal";
    $("largeTextSetting").checked = S.textSize === "large";
    $("autoAdjustSetting").checked = S.autoAdjust !== false;
    updateThemeButtons();
  }

  function updateThemeButtons() {
    document.querySelectorAll("[data-theme-choice]").forEach(b => {
      b.setAttribute("aria-pressed", b.dataset.themeChoice === (S.theme || "system"));
    });
  }

  function greetingKey() {
    const h = new Date().getHours();
    return h < 12 ? "greet_morning" : h < 17 ? "greet_afternoon" : "greet_evening";
  }

  function updateVoiceIcons() {
    $("voiceToggle").innerHTML = icon(voiceOn ? "volume" : "mute");
    $("voiceToggle").setAttribute("aria-label", T(voiceOn ? "voice_on" : "voice_off"));
    $("voiceSetting").checked = voiceOn;
    $("micBtn").innerHTML = icon("mic");
    $("micBtn").setAttribute("aria-label", T("speak"));
  }

  function updateTitle() {
    const names = { home: "nav_home", stats: "nav_stats", scan: "nav_scanner", chat: "nav_chat", profile: "nav_profile", settings: "settings" };
    $("pageTitle").textContent = T(names[activeTab]);
    document.title = `${T(names[activeTab])} · MyFit AI`;
  }

  function toast(text) {
    const t = $("toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2400);
  }

  /* ---------- tabs ---------- */
  /* ---------- about you: name and photo ---------- */
  function renderMe() {
    const me = Store.get().me || {};
    if (document.activeElement !== $("meName")) $("meName").value = me.name || "";
    $("meRemovePhoto").hidden = !me.photo;
    ["meAvatar", "homeAvatar"].forEach(id => { $(id).innerHTML = me.photo ? `<img src="${me.photo}" alt="">` : icon("user"); });
  }

  function setMe(patch) {
    Store.set({ me: { ...(Store.get().me || {}), ...patch } });
    S = Store.get();
    renderMe();
    renderHome();
  }

  function saveMe(e) {
    e.preventDefault();
    // No markup characters in the name: it is shown in greetings and speech
    setMe({ name: $("meName").value.replace(/[<>&"]/g, "").trim().slice(0, 30) });
    toast(T("me_saved"));
  }

  async function onMePhoto(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const img = await FoodScanner.fileToImage(file);
      setMe({ photo: makeThumb(img) });
      toast(T("me_saved"));
    } catch (err) {
      toast(T("me_photo_fail"));
    }
  }

  function removeMePhoto() { setMe({ photo: null }); }

  /* ---------- tabs ---------- */
  let settingsFrom = "profile";
  function showTab(name) {
    if (name === "settings" && activeTab !== "settings") settingsFrom = activeTab;
    activeTab = name;
    document.querySelectorAll(".screen").forEach(s => { s.hidden = s.dataset.screen !== name; });
    if (name === "scan" && !FoodScanner.enabled()) FoodScanner.preload();
    document.querySelectorAll("[data-tab]").forEach(b => {
      if (b.classList.contains("tab")) b.setAttribute("aria-current", b.dataset.tab === name ? "page" : "false");
    });
    if (name === "home") renderHome();
    if (name === "stats") renderStats();
    if (name === "scan") renderScanner();
    if (name === "profile") renderMe();
    if (name === "settings") renderLookOptions();
    MikoPet.wake();
    updateTitle();
    window.scrollTo({ top: 0 });
  }

  /* ---------- meals ---------- */
  function entriesFor(type) { return Store.todayMeals().filter(m => m.type === type); }

  // Picture for a logged entry: the user's own photo if they took one, else the food's illustration
  function mealThumb(m) {
    if (m.photo) return `<span class="thumb photo"><img src="${m.photo}" alt=""></span>`;
    const f = m.foodId ? FOOD_BY_ID(m.foodId) : null;
    if (f) return `<span class="thumb art">${FoodArt.svg(f)}</span>`;
    return `<span class="thumb">${icon(MEAL_ICON[m.type] || "apple")}</span>`;
  }

  function renderMealList(container, meals, withDelete) {
    container.innerHTML = "";
    if (!meals.length) {
      const e = document.createElement("div");
      e.className = "empty";
      e.innerHTML = `${icon("apple", "lg")}<p>${T("no_meals")}</p>`;
      container.append(e);
      return;
    }
    meals.forEach(m => {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = `${mealThumb(m)}
        <div class="grow"><strong>${esc(m.name)}</strong><small>${T(m.type)}${m.grams ? " · " + Math.round(m.grams) + " g" : ""}</small></div>
        <div class="end"><strong>${fmt(m.kcal)} kcal</strong><small>${round1(m.protein)} g ${T("protein").toLowerCase()}</small></div>`;
      if (withDelete) {
        const del = document.createElement("button");
        del.className = "icon-btn sm";
        del.type = "button";
        del.setAttribute("aria-label", T("delete") + ": " + m.name);
        del.innerHTML = icon("trash");
        del.onclick = () => { Store.removeMeal(m.id); renderHome(); if (mealDialogKey) renderMealDialog(); toast(T("toast_removed")); };
        row.append(del);
      }
      container.append(row);
    });
  }

  function macroTargets() {
    if (S.plan) return { carbs: S.plan.carbs, fat: S.plan.fat };
    return { carbs: Math.round(S.calorieTarget * 0.5 / 4), fat: Math.round(S.calorieTarget * 0.3 / 9) };
  }

  // Today's target after the next-day adjustment (see Features.adjustedTarget)
  function todayTarget() {
    S = Store.get();
    if (!S.autoAdjust) return S.calorieTarget;
    const yMeals = Store.mealsOn(Features.shiftDay(today(), -1));
    return Features.adjustedTarget({
      base: S.calorieTarget,
      yesterdayKcal: Features.sumMeals(yMeals).kcal,
      loggedYesterday: yMeals.length > 0,
      floor: S.profile && S.profile.sex === "female" ? 1200 : 1500
    });
  }

  function streakNow() { return Features.streakOf(Store.get().meals, today()); }

  /* ---------- home ---------- */
  // How full the cat looks now: the plan's starting weight, the goal, and the latest weight logged
  function bodyShapeNow() {
    const st = Store.get();
    const plan = st.plan || {};
    const prof = st.profile || {};
    const dates = Object.keys(st.weights || {}).sort();
    const current = dates.length ? st.weights[dates[dates.length - 1]] : prof.weightKg;
    return Features.bodyShape({ startKg: plan.startKg || prof.weightKg, currentKg: current, goalKg: prof.targetWeightKg });
  }

  function renderHome() {
    S = Store.get();
    renderMe();
    MikoPet.setBodyShape(bodyShapeNow());
    const totals = Store.todayTotals();
    const water = Store.todayWater();
    const pct = v => Math.min(100, Math.max(0, v * 100)) + "%";
    const tt = todayTarget();
    const split = splitMeals(tt);
    const macros = macroTargets();
    const adj = tt - S.calorieTarget;
    $("targetNote").textContent = adj ? T("target_adjusted", { d: (adj > 0 ? "+" : "") + adj, base: fmt(S.calorieTarget) }) : "";

    const streak = streakNow();
    $("progDate").textContent = new Intl.DateTimeFormat(LANG_LOCALE[lang], { day: "numeric", month: "short" }).format(new Date())
      + (streak ? " · " + T("streak", { n: streak }) : "");
    $("greeting").textContent = T(greetingKey());
    // Burned calories add to today's allowance, so logging a workout gives you more to eat
    const burned = Store.todayActivity().reduce((a, x) => a + x.kcal, 0);
    const allowance = tt + burned;
    const ratio = Math.min(1, totals.kcal / allowance);
    $("consumed").textContent = fmt(totals.kcal);
    $("calorieTarget").textContent = fmt(allowance);
    $("caloriesLeft").textContent = fmt(Math.max(0, allowance - totals.kcal));
    $("calorieBar").style.width = pct(ratio);
    $("ringFg").style.strokeDashoffset = String(RING_LEN * (1 - ratio));
    $("burnedHero").textContent = fmt(burned);
    renderActivity();
    $("proteinTotal").textContent = Math.round(totals.protein);
    $("proteinTarget").textContent = S.proteinTarget;
    $("proteinBar").style.width = pct(totals.protein / S.proteinTarget);
    $("carbsTotal").textContent = Math.round(totals.carbs);
    $("carbsBar").style.width = pct(totals.carbs / macros.carbs);
    $("fatTotal").textContent = Math.round(totals.fat);
    $("fatBar").style.width = pct(totals.fat / macros.fat);
    $("waterVal").textContent = fmt(water);
    $("waterVal2").textContent = fmt(water);
    $("waterTarget").textContent = fmt(S.waterTargetMl);
    $("waterBar").style.width = pct(water / S.waterTargetMl);
    $("waterNeed").textContent = water >= S.waterTargetMl ? T("water_goal") : T("water_need", { ml: fmt(S.waterTargetMl - water) });

    // Yesterday stays saved; the day view above starts empty each morning
    const yMeals = Store.mealsOn(Features.shiftDay(today(), -1));
    $("yesterdayCard").hidden = !yMeals.length;
    if (yMeals.length) {
      const y = Features.sumMeals(yMeals);
      $("yesterdayText").textContent = T("yesterday_hint", { kcal: fmt(y.kcal), n: yMeals.length });
    }

    // Basket banner: a meal in progress
    const b = S.basket;
    $("basketBanner").hidden = !b.items.length;
    if (b.items.length) $("basketBannerText").textContent = T("basket_draft_banner", { meal: T(b.meal), n: b.items.length });

    renderSuggestions(totals, split, tt);

    const grid = $("mealGrid");
    grid.innerHTML = "";
    MEALS.forEach(k => {
      const list = entriesFor(k);
      const kcal = list.reduce((a, m) => a + m.kcal, 0);
      const tile = document.createElement("div");
      tile.className = "meal-tile";
      tile.tabIndex = 0;
      tile.setAttribute("role", "button");
      tile.innerHTML = `
        <span class="kind">${icon(MEAL_ICON[k])}<span>${T(k)}</span></span>
        <span class="rec">${T("recommended", { min: Math.round(split[k] * 0.9), max: Math.round(split[k] * 1.1) })}</span>
        <span class="logged">${list.length ? fmt(kcal) + " kcal · " + list.length : T("meal_empty")}</span>`;
      const add = document.createElement("button");
      add.className = "add";
      add.type = "button";
      add.setAttribute("aria-label", T("add_food") + ": " + T(k));
      add.innerHTML = icon("plus");
      add.onclick = e => { e.stopPropagation(); startAddFor(k); };
      tile.append(add);
      tile.onclick = () => openMealDialog(k);
      tile.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMealDialog(k); } };
      grid.append(tile);
    });

    renderMealList($("mealList"), Store.todayMeals(), true);
  }

  // Sri Lankan dishes that fit what is left for the current meal
  function renderSuggestions(totals, split, tt) {
    const meal = guessMeal();
    const list = $("suggestList");
    list.innerHTML = "";
    $("suggestTitle").textContent = T("suggest_title", { meal: T(meal) });
    const mealMeals = entriesFor(meal);
    const mealKcal = mealMeals.reduce((a, m) => a + m.kcal, 0);
    const mealProtein = mealMeals.reduce((a, m) => a + m.protein, 0);
    const share = split[meal] / tt;
    const kcalLeft = Math.min(Math.max(0, split[meal] - mealKcal), Math.max(0, tt - totals.kcal));
    const proteinLeft = Math.max(0, S.proteinTarget * share - mealProtein);
    const picks = Features.suggestFoods(FOOD_DB, { kcalLeft, proteinLeft, meal, limit: 3 });
    if (!picks.length) {
      list.innerHTML = `<p class="caption">${T("suggest_none")}</p>`;
      return;
    }
    picks.forEach(p => {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = `<span class="thumb art">${FoodArt.svg(p.food)}</span>
        <div class="grow"><strong>${esc(foodName(p.food))}</strong><small>${esc(qtyText(p.count, portionName(p.food)))} · ${fmt(p.kcal)} kcal · ${round1(p.protein)} g</small></div>`;
      const add = document.createElement("button");
      add.className = "icon-btn sm add-chip";
      add.type = "button";
      add.setAttribute("aria-label", T("add_to_basket") + ": " + foodName(p.food));
      add.innerHTML = icon("plus");
      add.onclick = () => addToBasket({ food: p.food, count: p.count, meal });
      row.append(add);
      list.append(row);
    });
  }

  function startAddFor(meal) {
    pendingMeal = meal;
    showTab("scan");
    $("foodSearch").focus();
  }

  function openMealDialog(key) {
    mealDialogKey = key;
    renderMealDialog();
    $("mealDialog").showModal();
  }

  function renderMealDialog() {
    const list = entriesFor(mealDialogKey);
    const kcal = list.reduce((a, m) => a + m.kcal, 0);
    const split = splitMeals(S.calorieTarget);
    $("mealDialogTitle").textContent = T(mealDialogKey);
    $("mealDialogRec").textContent = T("recommended", { min: Math.round(split[mealDialogKey] * 0.9), max: Math.round(split[mealDialogKey] * 1.1) }) + (list.length ? ` · ${fmt(kcal)} kcal logged` : "");
    renderMealList($("mealDialogList"), list, true);
  }

  /* ---------- statistics ---------- */
  function daysBack(n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = Store.todayKey(d);
      const meals = Store.mealsOn(key);
      const sum = Features.sumMeals(meals);
      out.push({ key, date: d, kcal: sum.kcal, protein: sum.protein, carbs: sum.carbs, fat: sum.fat, count: meals.length });
    }
    return out;
  }

  function setRange(n) {
    range = n;
    $("rangeWeek").setAttribute("aria-pressed", n === 7);
    $("rangeMonth").setAttribute("aria-pressed", n === 30);
    renderStats();
  }

  function renderStats() {
    S = Store.get();
    const days = daysBack(range);
    const target = S.calorieTarget;
    $("statTarget").textContent = fmt(target);
    const max = Math.max(target, ...days.map(d => d.kcal));
    const chart = $("chart");
    chart.innerHTML = "";
    days.forEach((d, i) => {
      const col = document.createElement("div");
      col.className = "col";
      col.title = `${fmt(d.kcal)} kcal`;
      const fill = document.createElement("div");
      fill.className = "fill" + (d.kcal > target * 1.1 ? " over" : "");
      fill.style.height = d.kcal ? Math.max(4, d.kcal / max * 100) + "%" : "2px";
      const lab = document.createElement("small");
      const showLabel = range === 7 || i % 5 === 0 || i === days.length - 1;
      if (showLabel) lab.textContent = range === 7
        ? new Intl.DateTimeFormat(LANG_LOCALE[lang], { weekday: "short" }).format(d.date)
        : new Intl.DateTimeFormat(LANG_LOCALE[lang], { day: "numeric" }).format(d.date);
      col.append(fill, lab);
      chart.append(col);
    });

    const logged = days.filter(d => d.count > 0);
    const avg = logged.length ? logged.reduce((a, d) => a + d.kcal, 0) / logged.length : 0;
    const avgP = logged.length ? logged.reduce((a, d) => a + d.protein, 0) / logged.length : 0;
    const avgC = logged.length ? logged.reduce((a, d) => a + d.carbs, 0) / logged.length : 0;
    const avgF = logged.length ? logged.reduce((a, d) => a + d.fat, 0) / logged.length : 0;
    const onTarget = logged.filter(d => Math.abs(d.kcal - target) <= target * 0.1).length;
    $("avgKcal").textContent = logged.length ? fmt(avg) : "—";
    $("avgProtein").textContent = logged.length ? Math.round(avgP) + " g" : "—";
    $("avgCarbsFat").textContent = logged.length ? `${Math.round(avgC)} · ${Math.round(avgF)} g` : "—";
    $("daysOn").textContent = `${onTarget} / ${logged.length || 0}`;

    renderWeight();

    const list = $("dayList");
    list.innerHTML = "";
    const withData = days.filter(d => d.count > 0).reverse();
    if (!withData.length) {
      list.innerHTML = `<div class="empty">${icon("chart", "lg")}<p>${T("no_data")}</p></div>`;
      return;
    }
    withData.forEach(d => {
      const row = document.createElement("div");
      row.className = "row";
      const status = d.kcal > target * 1.1 ? "over_target" : d.kcal < target * 0.9 ? "under_target" : "on_target";
      row.innerHTML = `<div class="grow"><strong>${new Intl.DateTimeFormat(LANG_LOCALE[lang], { weekday: "short", day: "numeric", month: "short" }).format(d.date)}</strong><small>${T(status)}</small></div>
        <div class="end"><strong>${fmt(d.kcal)} kcal</strong><small>${Math.round(d.protein)} g ${T("protein").toLowerCase()} · ${Math.round(d.carbs)} g ${T("carbs_short")} · ${Math.round(d.fat)} g ${T("fat_short")}</small></div>`;
      list.append(row);
    });
  }

  /* ---------- weight log ---------- */
  function lineChartSVG(days, series, trend) {
    const W = 320, H = 150, padL = 40, padR = 10, padT = 12, padB = 22;
    const vals = series.map(p => p.kg);
    let min = Math.min(...vals), max = Math.max(...vals);
    if (max - min < 1) { min -= 0.5; max += 0.5; }
    const idx = {};
    days.forEach((d, i) => { idx[d] = i; });
    const x = i => padL + (days.length <= 1 ? 0 : i / (days.length - 1)) * (W - padL - padR);
    const y = kg => padT + (1 - (kg - min) / (max - min)) * (H - padT - padB);
    const trendPts = trend.map(p => `${x(idx[p.date]).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
    const dots = series.map(p => `<circle class="wc-dot" cx="${x(idx[p.date]).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="3.5"/>`).join("");
    const first = days[0], last = days[days.length - 1];
    const fmtDay = k => new Intl.DateTimeFormat(LANG_LOCALE[lang], { day: "numeric", month: "short" }).format(new Date(k + "T12:00:00"));
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T("weight_trend"))}">
      <line class="wc-grid" x1="${padL}" x2="${W - padR}" y1="${padT}" y2="${padT}"/>
      <line class="wc-grid" x1="${padL}" x2="${W - padR}" y1="${H - padB}" y2="${H - padB}"/>
      <text class="wc-label" x="0" y="${padT + 4}">${max.toFixed(1)}</text>
      <text class="wc-label" x="0" y="${H - padB}">${min.toFixed(1)}</text>
      <text class="wc-label" x="${padL}" y="${H - 4}">${fmtDay(first)}</text>
      <text class="wc-label" x="${W - padR}" y="${H - 4}" text-anchor="end">${fmtDay(last)}</text>
      <polyline class="wc-trend" points="${trendPts}"/>
      ${dots}
    </svg>`;
  }

  function renderWeight() {
    S = Store.get();
    const days = [];
    for (let i = range - 1; i >= 0; i--) days.push(Features.shiftDay(today(), -i));
    const series = Features.weightSeries(S.weights, today(), range);
    const change = Features.weightChange(series);
    $("weightChange").textContent = change == null ? "" : T("weight_change", { kg: (change > 0 ? "+" : "") + change });
    $("weightChart").innerHTML = series.length ? lineChartSVG(days, series, Features.movingAverage(series, 3)) : "";
    $("weightNone").hidden = series.length > 0;
    const keys = Object.keys(S.weights).sort();
    $("weightUpdatePlan").hidden = !(S.profile && keys.length);
    if (document.activeElement !== $("weightInput")) $("weightInput").value = S.weights[today()] || "";
  }

  function saveWeight(e) {
    e.preventDefault();
    const kg = Number($("weightInput").value);
    if (!(kg >= 30 && kg <= 250)) { toast(T("err_number")); return; }
    Store.set({ weights: { ...Store.get().weights, [today()]: round1(kg) } });
    toast(T("weight_saved"));
    renderWeight();
  }

  // Re-plan from the latest weigh-in, keeping the same goal and target
  function updatePlanWithWeight() {
    S = Store.get();
    const keys = Object.keys(S.weights).sort();
    if (!S.profile || !keys.length) return;
    const profile = { ...S.profile, weightKg: S.weights[keys[keys.length - 1]] };
    try {
      const plan = buildPlan({ profile, goal: profile.goal, targetWeightKg: profile.targetWeightKg, months: profile.months });
      Store.set({ profile, plan, calorieTarget: plan.calories, proteinTarget: plan.protein });
      S = Store.get();
      fillPlanForm();
      renderPlan(plan);
      toast(T("plan_updated"));
      renderHome();
    } catch (err) {
      toast(T(err.message === "target_not_lower" ? "err_target_not_lower" : "err_target_not_higher"));
    }
  }

  /* ---------- activity (calories burned) ---------- */
  const RING_LEN = 2 * Math.PI * 50;
  const ACTIVITY_PRESETS = [
    // met: metabolic equivalent (rounded from the Compendium of Physical Activities). kcal = met × kg × hours
    { key: "act_walk", met: 3.5, min: 30 },
    { key: "act_run", met: 9.8, min: 30 },
    { key: "act_cycle", met: 7.5, min: 30 },
    { key: "act_gym", met: 5.0, min: 45 },
    { key: "act_swim", met: 6.0, min: 30 },
    { key: "act_yoga", met: 2.5, min: 30 }
  ];
  const INTENSITY_MET = { light: 3.0, moderate: 5.0, vigorous: 8.0 };
  const ACT_MIN_STEP = 5, ACT_MIN_MAX = 600;
  const DEFAULT_WEIGHT_KG = 70;
  let actDraft = null;   // the activity being set up in the dialog: { name, met, minutes, custom }

  // Weight used for the burn: latest weigh-in, then the profile, then 70 kg
  function activityWeight() {
    const st = Store.get();
    const keys = Object.keys(st.weights || {}).sort();
    const last = keys.length ? st.weights[keys[keys.length - 1]] : null;
    return last || (st.profile && st.profile.weightKg) || DEFAULT_WEIGHT_KG;
  }

  function kcalFor(met, minutes) {
    return Math.round(met * activityWeight() * minutes / 60);
  }

  function renderActivity() {
    const list = Store.todayActivity();
    const total = list.reduce((a, x) => a + x.kcal, 0);
    $("burnedVal").textContent = fmt(total);
    $("activityNote").textContent = list.length ? T("activity_count", { n: list.length }) : T("activity_none");
    const box = $("activityList");
    box.innerHTML = "";
    list.forEach(a => {
      const chip = document.createElement("span");
      chip.className = "chip-act";
      const label = document.createElement("span");
      label.textContent = `${a.name}${a.minutes ? ` · ${a.minutes} ${T("act_min")}` : ""} · ${fmt(a.kcal)} kcal`;
      const x = document.createElement("button");
      x.type = "button";
      x.className = "chip-x";
      x.setAttribute("aria-label", T("activity_remove"));
      x.innerHTML = icon("close");
      x.onclick = () => { Store.removeActivity(a.id); renderHome(); };
      chip.append(label, x);
      box.appendChild(chip);
    });
  }

  function logActivity(name, kcal, extra = {}) {
    const k = Math.round(Number(kcal));
    if (!(k >= 1 && k <= 3000)) { toast(T("activity_bad")); return false; }
    const clean = String(name || "").replace(/[<>&"]/g, "").trim().slice(0, 40) || T("activity_custom");
    Store.addActivity({ name: clean, kcal: k, ...extra });
    renderHome();
    MikoPet.reactHappy();
    toast(T("activity_saved", { kcal: fmt(k) }));
    return true;
  }

  function openActivityDialog() {
    const grid = $("presetGrid");
    grid.innerHTML = "";
    ACTIVITY_PRESETS.forEach((p, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "preset tone-" + (i % 4);
      b.innerHTML = `<span class="preset-ico">${icon("flame")}</span><strong>${T(p.key)}</strong><small>${p.min} ${T("act_min")} · ${fmt(kcalFor(p.met, p.min))} kcal</small>`;
      b.onclick = () => pickActivity({ name: T(p.key), met: p.met, minutes: p.min, custom: false });
      grid.appendChild(b);
    });
    const other = document.createElement("button");
    other.type = "button";
    other.className = "preset tone-" + (ACTIVITY_PRESETS.length % 4);
    other.innerHTML = `<span class="preset-ico">${icon("flame")}</span><strong>${T("activity_custom")}</strong><small>${T("act_other_hint")}</small>`;
    other.onclick = () => pickActivity({ name: "", met: INTENSITY_MET.moderate, minutes: 30, custom: true });
    grid.appendChild(other);
    actDraft = null;
    $("activityForm").hidden = true;
    $("activityDialog").showModal();
  }

  // Choose an activity, then set its minutes (and intensity for "other")
  function pickActivity(draft) {
    actDraft = draft;
    $("actName").value = draft.custom ? "" : draft.name;
    $("actIntensity").value = "moderate";
    $("actKcal").value = "";
    $("actIntensityRow").hidden = !draft.custom;
    $("activityForm").hidden = false;
    renderActivityDraft();
  }

  function renderActivityDraft() {
    if (!actDraft) return;
    $("actMinVal").textContent = `${actDraft.minutes} ${T("act_min")}`;
    $("actEst").textContent = fmt(kcalFor(actDraft.met, actDraft.minutes));
  }

  function stepActivityMinutes(dir) {
    if (!actDraft) return;
    actDraft.minutes = Math.max(ACT_MIN_STEP, Math.min(ACT_MIN_MAX, actDraft.minutes + dir * ACT_MIN_STEP));
    renderActivityDraft();
  }

  // Save: a typed calorie figure (from a watch) wins; otherwise the estimate from minutes and weight
  function saveActivityDraft(e) {
    e.preventDefault();
    if (!actDraft) return;
    const typed = Number($("actKcal").value);
    const kcal = typed > 0 ? typed : kcalFor(actDraft.met, actDraft.minutes);
    const name = $("actName").value.trim() || actDraft.name;
    if (logActivity(name, kcal, { minutes: actDraft.minutes, met: actDraft.met })) {
      actDraft = null;
      $("activityDialog").close();
    }
  }

  /* ---------- water ---------- */
  function changeWater(ml) {
    const before = Store.todayWater();
    Store.addWater(ml);
    renderHome();
    if (ml > 0 && before < S.waterTargetMl && Store.todayWater() >= S.waterTargetMl) MikoPet.reactHappy();
    toast(T("toast_water"));
  }

  /* ---------- scanner, basket, quick add ---------- */
  function searchFoods(q) {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return FOOD_DB.filter(f => [f.name.en, f.name.si, f.name.ta, f.id.replace("_", " ")]
      .some(n => n.toLowerCase().includes(s))).slice(0, 8);
  }

  function renderSearch() {
    const box = $("searchResults");
    box.innerHTML = "";
    const q = $("foodSearch").value;
    if (!q.trim()) return;
    searchFoods(q).forEach(f => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "result";
      b.innerHTML = `<span class="result-art">${FoodArt.svg(f)}</span><span class="grow">${esc(foodName(f))}</span><small>${Math.round(f.kcal * f.portionG / 100)} kcal · ${esc(portionName(f))}</small>`;
      b.onclick = () => openFoodDialog(f);
      box.append(b);
    });
    const custom = document.createElement("button");
    custom.type = "button";
    custom.className = "result";
    custom.innerHTML = `<span>${T("add_own_food")}</span>${icon("chevron", "sm")}`;
    custom.onclick = () => openCustom(q.trim());
    box.append(custom);
  }

  function renderQuick() {
    const favs = S.favourites.map(FOOD_BY_ID).filter(Boolean);
    const favBox = $("favList");
    favBox.innerHTML = "";
    if (!favs.length) favBox.innerHTML = `<span class="caption">${T("no_favourites")}</span>`;
    favs.forEach(f => favBox.append(quickChip(f)));

    const seen = new Set();
    const recent = [];
    Store.get().meals.slice().reverse().forEach(m => {
      if (m.foodId && !seen.has(m.foodId) && recent.length < 8) { seen.add(m.foodId); const f = FOOD_BY_ID(m.foodId); if (f) recent.push(f); }
    });
    const recBox = $("recentList");
    recBox.innerHTML = "";
    if (!recent.length) recBox.innerHTML = `<span class="caption">${T("meal_empty")}</span>`;
    recent.forEach(f => recBox.append(quickChip(f)));
  }

  function quickChip(food) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.title = T("quick_add");
    b.textContent = foodName(food);
    b.onclick = () => quickAdd(food);
    return b;
  }

  // One tap: log one portion straight to the meal for the time of day
  function quickAdd(food) {
    const v = Features.portionValues(food, 1);
    const type = guessMeal();
    Store.addMeal({ name: foodName(food), type, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, grams: food.portionG, foodId: food.id });
    reactTo(v.kcal, food.cat);
    toast(T("toast_saved"));
    renderScanner();
  }

  // Basket: foods picked for one meal, saved together
  // Grams are the source of truth for a basket food; the piece count is worked out from them
  function gramsOf(it) {
    return it.grams != null ? it.grams : (it.per.grams || 0) * it.count;
  }

  function scaled(it) {
    if (!it.foodId) {
      const c = it.count;
      return { kcal: it.per.kcal * c, protein: it.per.protein * c, carbs: it.per.carbs * c, fat: it.per.fat * c, grams: (it.per.grams || 0) * c };
    }
    const g = gramsOf(it);
    const f = g / (it.per.grams || 1);
    return { kcal: it.per.kcal * f, protein: it.per.protein * f, carbs: it.per.carbs * f, fat: it.per.fat * f, grams: g };
  }

  // Countable foods (eggs, roti, vadai...) go up by whole pieces. Everything else goes up by 5 g.
  const PIECE_RE = /^(\d+|½|1\/2)?\s*(egg|roti|hopper|nests?|cake|vadai|samosa|biscuit|breast|scoop|piece|burger|slice|medium|glass|can)\b/i;
  const isPieceFood = f => !!f && PIECE_RE.test((f.portion && f.portion.en) || "");
  const isPieceItem = it => !!it.foodId && isPieceFood(FOOD_BY_ID(it.foodId));
  const WEIGHT_STEP_G = 5, MAX_PIECES = 20, MAX_GRAMS = 2000;

  // Step size and allowed range for a basket food
  function basketRange(it) {
    const per = it.per.grams || 1;
    return isPieceItem(it) ? { step: per, min: per, max: per * MAX_PIECES } : { step: WEIGHT_STEP_G, min: WEIGHT_STEP_G, max: MAX_GRAMS };
  }

  // Set a basket food to a number of grams, or whole pieces for countable foods
  function withAmount(it, grams) {
    const per = it.per.grams || 1;
    if (isPieceItem(it)) {
      const count = Math.max(1, Math.min(MAX_PIECES, Math.round(grams / per)));
      return { ...it, count, grams: count * per };
    }
    const g = Math.round(Math.max(WEIGHT_STEP_G, Math.min(MAX_GRAMS, grams)));
    return { ...it, grams: g, count: Math.round((g / per) * 100) / 100 };
  }

  // Typed value: a piece count for countable foods, grams for the rest
  function setBasketAmount(index, value) {
    const b = Store.get().basket;
    const items = [...b.items];
    const it = items[index];
    if (!it || !it.foodId) return;
    const v = Number(value) || 0;
    items[index] = withAmount(it, isPieceItem(it) ? v * (it.per.grams || 1) : v);
    Store.basketSet(b.meal, items);
    renderScanner();
  }

  // "3 × 1 egg" for countable foods, "105 g" for weighed foods
  const amountText = it => (isPieceItem(it) ? qtyText(it.count, it.portion) : `${Math.round(gramsOf(it))} g`);

  function addToBasket({ food = null, count = 1, custom = null, photo = null, meal = null }) {
    const b = Store.get().basket;
    const mealKey = b.items.length && b.meal ? b.meal : (meal || $("mealSelect").value || guessMeal());
    const items = [...b.items];
    if (custom) {
      items.push({ key: "c" + Date.now(), foodId: null, name: custom.name, portion: "", count: 1, per: custom.per, photo: null });
    } else {
      const per = Features.portionValues(food, 1);
      const idx = items.findIndex(it => it.foodId === food.id);
      if (idx >= 0) {
        const cur = items[idx], per = cur.per.grams || 0;
        const g = gramsOf(cur) + count * per;
        items[idx] = { ...cur, grams: g, count: per ? Math.round((g / per) * 100) / 100 : cur.count + count, photo: cur.photo || photo };
      } else {
        items.push({
          key: food.id, foodId: food.id, name: foodName(food), portion: portionName(food), count,
          per: { kcal: per.kcal, protein: per.protein, carbs: per.carbs, fat: per.fat, grams: food.portionG },
          photo
        });
      }
    }
    Store.basketSet(mealKey, items);
    toast(T("toast_saved"));
    if (activeTab === "scan") renderScanner();
    S = Store.get();
  }

  function changeBasketItem(index, delta) {
    const b = Store.get().basket;
    const items = [...b.items];
    const it = items[index];
    if (!it) return;
    if (delta === 0) items.splice(index, 1);
    else if (it.foodId) {
      // One click moves by a piece (countable foods) or by 5 g (weighed foods)
      const r = basketRange(it);
      items[index] = withAmount(it, Math.max(r.min, Math.min(r.max, gramsOf(it) + delta * r.step)));
    }
    Store.basketSet(b.meal, items);
    renderScanner();
  }

  function renderBasket() {
    const b = Store.get().basket;
    $("basketCard").hidden = !b.items.length;
    if (!b.items.length) return;
    $("basketTitle").textContent = T("basket_head", { meal: T(b.meal), n: b.items.length });
    const list = $("basketList");
    list.innerHTML = "";
    b.items.forEach((it, i) => {
      const v = scaled(it);
      const row = document.createElement("div");
      row.className = "row";
      const thumbHtml = it.photo ? `<span class="thumb photo"><img src="${it.photo}" alt=""></span>`
        : it.foodId ? `<span class="thumb art">${FoodArt.svg(FOOD_BY_ID(it.foodId))}</span>` : `<span class="thumb">${icon("apple")}</span>`;
      row.innerHTML = `${thumbHtml}
        <div class="grow"><strong>${esc(it.name)}</strong><small>${it.foodId ? esc(amountText(it)) : T("custom_food")} · ${fmt(v.kcal)} kcal</small></div>`;
      const controls = document.createElement("div");
      controls.className = "qty";
      if (it.foodId) {
        const piece = isPieceItem(it);
        const minus = document.createElement("button");
        minus.type = "button"; minus.className = "stepper-round sm"; minus.setAttribute("aria-label", T("fewer"));
        minus.innerHTML = icon("minus");
        minus.onclick = () => changeBasketItem(i, -1);
        const plus = document.createElement("button");
        plus.type = "button"; plus.className = "stepper-round sm solid"; plus.setAttribute("aria-label", T("more"));
        plus.innerHTML = icon("plus");
        plus.onclick = () => changeBasketItem(i, 1);
        const amount = document.createElement("input");
        amount.type = "number"; amount.inputMode = "numeric";
        amount.min = piece ? "1" : "5"; amount.step = piece ? "1" : "5";
        amount.className = "input grams-field";
        amount.value = String(piece ? it.count : Math.round(gramsOf(it)));
        amount.setAttribute("aria-label", T(piece ? "pieces" : "grams_label"));
        amount.onchange = () => setBasketAmount(i, amount.value);
        controls.append(amount, minus, plus);
      }
      const del = document.createElement("button");
      del.type = "button"; del.className = "icon-btn sm"; del.setAttribute("aria-label", T("delete") + ": " + it.name);
      del.innerHTML = icon("trash");
      del.onclick = () => changeBasketItem(i, 0);
      controls.append(del);
      row.append(controls);
      list.append(row);
    });
    const t = Features.sumMeals(b.items.map(scaled));
    $("basketTotal").textContent = `${fmt(t.kcal)} kcal · ${round1(t.protein)} g ${T("protein").toLowerCase()} · ${round1(t.carbs)} g ${T("carbs_short")} · ${round1(t.fat)} g ${T("fat_short")}`;
  }

  function saveBasket() {
    const b = Store.get().basket;
    if (!b.items.length) return;
    const totals = Features.sumMeals(b.items.map(scaled));
    b.items.forEach(it => {
      const v = scaled(it);
      const label = !it.foodId ? it.name
        : isPieceItem(it) ? (it.count === 1 ? it.name : `${it.name} ×${countLabel(it.count)}`)
        : `${it.name} · ${Math.round(v.grams)} g`;
      Store.addMeal({
        name: label, type: b.meal, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat,
        grams: v.grams, foodId: it.foodId || undefined, photo: it.photo || undefined
      });
    });
    Store.basketClear();
    pendingMeal = null;
    toast(T("meal_saved"));
    reactTo(totals.kcal, b.items.some(it => it.foodId && FOOD_BY_ID(it.foodId) && FOOD_BY_ID(it.foodId).cat === "fast") ? "fast" : "");
    showTab("home");
  }

  function renderScanner() {
    S = Store.get();
    renderBasket();
    renderQuick();
    renderSearch();
    setMealSelectForBasket();
  }

  // Basket with items keeps its meal, so the meal picker follows it
  function setMealSelectForBasket() {
    const b = Store.get().basket;
    const sel = $("mealSelect");
    if (b.items.length) { sel.value = b.meal; sel.disabled = true; }
    else sel.disabled = false;
  }

  /* ---------- food dialog ---------- */
  function guessMeal() {
    if (pendingMeal) return pendingMeal;
    const h = new Date().getHours();
    return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snack" : "dinner";
  }

  function openFoodDialog(food, photo = null) {
    dlg = { food, count: 1, custom: false, photo };
    $("foodTitle").textContent = foodName(food);
    $("foodHero").innerHTML = photo ? `<img src="${photo}" alt="">` : FoodArt.svg(food);
    $("customFields").hidden = true;
    $("portionBox").hidden = false;
    $("foodSubmit").textContent = T("add_to_basket");
    const b = Store.get().basket;
    $("mealSelect").value = b.items.length ? b.meal : guessMeal();
    $("mealSelect").disabled = !!b.items.length;
    renderPortion();
    $("foodDialog").showModal();
  }

  function openCustom(name) {
    dlg = { food: null, count: 1, custom: true, photo: null };
    $("foodTitle").textContent = T("add_food");
    $("foodHero").innerHTML = FoodArt.svg(null);
    $("customName").value = name || "";
    $("customKcal").value = "";
    $("customProtein").value = "";
    $("customCarbs").value = "";
    $("customFat").value = "";
    $("customFields").hidden = false;
    $("portionBox").hidden = true;
    $("foodSubmit").textContent = T("add_to_basket");
    const b = Store.get().basket;
    $("mealSelect").value = b.items.length ? b.meal : guessMeal();
    $("mealSelect").disabled = !!b.items.length;
    $("foodDialog").showModal();
  }

  function renderPortion() {
    const f = dlg.food;
    if (!f) return;
    const v = Features.portionValues(f, dlg.count);
    const on = Store.get().favourites.includes(f.id);
    if (isPieceFood(f)) {
      $("portionCount").textContent = countLabel(dlg.count);
      $("portionLabel").textContent = `${T("count_label", { count: countLabel(dlg.count), portion: portionName(f) })} · ${v.grams} g`;
    } else {
      $("portionCount").textContent = `${v.grams} g`;
      $("portionLabel").textContent = `${portionName(f)} · ${countLabel(dlg.count)} ×`;
    }
    $("portionKcal").textContent = fmt(v.kcal);
    $("portionProtein").textContent = round1(v.protein);
    $("portionCarbs").textContent = round1(v.carbs);
    $("portionFat").textContent = round1(v.fat);
    const fav = $("favToggle");
    fav.classList.toggle("on", on);
    fav.setAttribute("aria-pressed", on);
    fav.setAttribute("aria-label", on ? T("fav_remove") : T("fav_add"));
  }

  // Food dialog: countable foods go up by one piece; weighed foods go up by 5 g
  function stepPortion(dir) {
    const f = dlg.food;
    if (!f) return;
    const per = f.portionG || 1;
    if (isPieceFood(f)) dlg.count = Math.max(1, Math.min(MAX_PIECES, dlg.count + dir));
    else {
      const g = Math.max(WEIGHT_STEP_G, Math.min(MAX_GRAMS, Math.round(dlg.count * per) + dir * WEIGHT_STEP_G));
      dlg.count = Math.round((g / per) * 100) / 100;
    }
    renderPortion();
  }

  function saveFood(e) {
    e.preventDefault();
    if (dlg.custom) {
      const name = $("customName").value.trim();
      const kcal = Number($("customKcal").value), protein = Number($("customProtein").value);
      const carbs = Number($("customCarbs").value || 0), fat = Number($("customFat").value || 0);
      if (!name || $("customKcal").value === "" || $("customProtein").value === "" || !(kcal >= 0) || !(protein >= 0) || !(carbs >= 0) || !(fat >= 0)) {
        toast(T("err_fill"));
        return;
      }
      addToBasket({ custom: { name, per: { kcal, protein, carbs, fat, grams: 0 } }, meal: $("mealSelect").value });
    } else {
      addToBasket({ food: dlg.food, count: dlg.count, photo: dlg.photo, meal: $("mealSelect").value });
    }
    pendingMeal = null;
    $("foodDialog").close();
    showTab("scan");
  }

  // Miko reacts to what you ate
  function reactTo(kcal, cat) {
    if (MikoChat.isHighCalorie(kcal, cat)) {
      MikoPet.reactNo();
      MikoPet.say(T("high_meal"), 4500);
      speakIfOn(T("high_meal"));
    } else {
      MikoPet.reactHappy();
      MikoPet.say(T("meal_added"), 3200);
      speakIfOn(T("meal_added"));
    }
    checkUnlocks();
  }

  /* ---------- camera & photo recognition ---------- */
  // A small JPEG copy of a photo, kept with the meal so the log shows what was eaten
  function makeThumb(img) {
    const max = 160;
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const r = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * r));
    c.height = Math.max(1, Math.round(h * r));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  }

  async function onPhotoPicked(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    $("scanDialog").showModal();
    $("scanPreview").src = "";
    $("scanStatus").textContent = T("scan_loading");
    $("scanChips").innerHTML = "";
    fillAllFoods();
    if (FoodScanner.enabled()) return scanWithAI(file);
    try {
      const img = await FoodScanner.fileToImage(file);
      scanPhoto = makeThumb(img);
      $("scanPreview").src = img.src;
      const { candidates } = await FoodScanner.classify(img);
      $("scanStatus").textContent = candidates.length ? T("scan_guess") : T("scan_not_sure");
      candidates.forEach(c => {
        const food = FOOD_BY_ID(c.id);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "chip";
        b.textContent = foodName(food);
        b.onclick = () => { $("scanDialog").close(); openFoodDialog(food, scanPhoto); };
        $("scanChips").append(b);
      });
    } catch (err) {
      $("scanStatus").textContent = T("scan_unavailable");
    }
  }

  // Cloud scan: every food in the photo, with its portion, nutrition and an eat or limit verdict
  async function scanWithAI(file) {
    $("scanStatus").textContent = T("scan_ai_busy");
    $("aiMealWrap").hidden = true;
    $("scanChips").innerHTML = "";
    try {
      const { img, items } = await FoodScanner.analyzeWithAI(file);
      scanPhoto = makeThumb(img);
      $("scanPreview").src = img.src;
      renderAIResult(items);
    } catch (err) {
      $("scanStatus").textContent = T("scan_ai_fail");
    }
  }

  function renderAIResult(items) {
    const box = $("scanChips");
    box.innerHTML = "";
    if (!items.length) { $("scanStatus").textContent = T("scan_ai_none"); return; }
    $("scanStatus").textContent = T("scan_ai_done", { n: items.length });
    $("aiMealWrap").hidden = false;
    const target = todayTarget();
    const entries = [];

    function logItem(entry) {
      if (entry.logged) return;
      const it = entry.item;
      Store.addMeal({
        name: it.brand ? `${it.brand} ${it.name}` : it.name, type: $("aiMeal").value,
        kcal: it.kcal, protein: it.protein, carbs: it.carbs, fat: it.fat, grams: it.grams, photo: scanPhoto
      });
      entry.logged = true;
      entry.card.classList.add("logged");
      entry.btn.disabled = true;
    }

    items.forEach(it => {
      const verdict = Features.verdictFor(it, target);
      const card = document.createElement("div");
      card.className = "ai-item";
      const head = document.createElement("div");
      head.className = "ai-head";
      const title = document.createElement("strong");
      title.textContent = (it.brand ? it.brand + " " : "") + it.name;
      const chip = document.createElement("span");
      chip.className = `ai-verdict ${verdict}`;
      chip.textContent = T("verdict_" + verdict);
      head.append(title, chip);
      const macros = document.createElement("div");
      macros.className = "ai-macros";
      macros.textContent = `${it.grams} g · ${it.kcal} kcal · ${T("carbs_short")} ${it.carbs} g · ${T("protein")} ${it.protein} g · ${T("fat_short")} ${it.fat} g`;
      const note = document.createElement("small");
      note.className = "caption";
      note.textContent = it.vitamins ? `${T("ai_vitamins")}: ${it.vitamins}` : T("ai_estimate");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary";
      btn.textContent = T("log_item");
      const entry = { item: it, card, btn, logged: false };
      btn.onclick = () => { logItem(entry); S = Store.get(); renderHome(); };
      entries.push(entry);
      card.append(head, macros, note, btn);
      box.append(card);
    });

    const all = document.createElement("button");
    all.type = "button";
    all.className = "btn btn-primary btn-block";
    all.textContent = T("log_all");
    all.onclick = () => {
      entries.forEach(logItem);
      S = Store.get();
      renderHome();
      toast(T("meal_added"));
    };
    box.append(all);
  }

  function fillAllFoods() {
    const sel = $("allFoods");
    sel.innerHTML = "";
    const first = document.createElement("option");
    first.value = ""; first.textContent = T("scan_pick_list");
    sel.append(first);
    FOOD_DB.forEach(f => {
      const o = document.createElement("option");
      o.value = f.id; o.textContent = foodName(f);
      sel.append(o);
    });
  }

  /* ---------- barcode (packaged food, Open Food Facts) ---------- */
  async function lookupBarcode(code) {
    code = String(code || "").replace(/\s+/g, "");
    const status = $("barcodeStatus");
    if (!/^\d{6,14}$/.test(code)) { status.textContent = T("err_number"); return; }
    status.textContent = T("barcode_loading");
    try {
      const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,serving_size,serving_quantity,nutriments`;
      const res = await fetch(url);
      const json = await res.json();
      const p = json && json.product;
      const n = p && p.nutriments;
      const kcal = n ? (n["energy-kcal_100g"] ?? (n["energy_100g"] != null ? n["energy_100g"] / 4.184 : undefined)) : undefined;
      if (!p || kcal == null) { status.textContent = T("barcode_none"); return; }
      const name = [p.product_name, p.brands].filter(Boolean).join(" · ") || "Packaged food";
      const serving = Number(p.serving_quantity) || 100;
      const portion = p.serving_size || `${serving} g`;
      const food = {
        id: "off_" + code, cat: "packaged", kcal, protein: Number(n.proteins_100g) || 0,
        carbs: Number(n.carbohydrates_100g) || 0, fat: Number(n.fat_100g) || 0, portionG: serving,
        name: { en: name, si: name, ta: name }, portion: { en: portion, si: portion, ta: portion }, labels: []
      };
      status.textContent = "";
      openFoodDialog(food);
    } catch (err) {
      status.textContent = T("scan_unavailable");
    }
  }

  async function onBarcodePhoto(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!("BarcodeDetector" in window)) { $("barcodeStatus").textContent = T("barcode_unsupported"); return; }
    try {
      const bitmap = await createImageBitmap(file);
      const found = await new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] }).detect(bitmap);
      if (!found.length) { $("barcodeStatus").textContent = T("barcode_none"); return; }
      $("barcodeCode").value = found[0].rawValue;
      lookupBarcode(found[0].rawValue);
    } catch (err) {
      $("barcodeStatus").textContent = T("barcode_unsupported");
    }
  }

  /* ---------- plan ---------- */
  function fillPlanForm() {
    const p = S.profile || {};
    if (p.sex) $("pSex").value = p.sex;
    if (p.age) $("pAge").value = p.age;
    if (p.heightCm) $("pHeight").value = p.heightCm;
    if (p.weightKg) $("pWeight").value = p.weightKg;
    if (p.activity) $("pActivity").value = p.activity;
    if (p.goal) $("pGoal").value = p.goal;
    if (p.targetWeightKg) $("pTarget").value = p.targetWeightKg;
    if (p.months) $("pMonths").value = p.months;
  }

  function notice(kind, text) {
    const d = document.createElement("div");
    d.className = "notice " + kind;
    d.innerHTML = icon(kind === "danger" ? "alert" : kind === "warning" ? "alert" : "info");
    const span = document.createElement("span"); span.textContent = text;
    d.append(span);
    return d;
  }

  function makePlan(e) {
    e.preventDefault();
    const profile = {
      sex: $("pSex").value,
      age: Number($("pAge").value),
      heightCm: Number($("pHeight").value),
      weightKg: Number($("pWeight").value),
      activity: $("pActivity").value,
      goal: $("pGoal").value,
      targetWeightKg: Number($("pTarget").value),
      months: Math.round(Number($("pMonths").value))
    };
    const bad = !(profile.age >= 10 && profile.age <= 100) || !(profile.heightCm >= 120 && profile.heightCm <= 230) ||
      !(profile.weightKg >= 30 && profile.weightKg <= 250) || !(profile.targetWeightKg >= 30 && profile.targetWeightKg <= 250) ||
      !(profile.months >= 1 && profile.months <= 24);
    const out = $("planResult");
    out.innerHTML = "";
    if (bad) { out.append(notice("danger", T("err_fill"))); return; }
    let plan;
    try {
      plan = buildPlan({ profile, goal: profile.goal, targetWeightKg: profile.targetWeightKg, months: profile.months });
    } catch (err) {
      out.append(notice("danger", T(err.message === "target_not_lower" ? "err_target_not_lower" : "err_target_not_higher")));
      return;
    }
    if (plan) plan.startKg = profile.weightKg;
    Store.set({ profile, plan });
    S = Store.get();
    renderPlan(plan);
  }

  function renderPlan(plan) {
    const out = $("planResult");
    out.innerHTML = "";
    const kv = document.createElement("div");
    kv.className = "kv";
    kv.innerHTML = `
      <div class="wide"><small>${T("daily_calories")}</small><strong>${fmt(plan.calories)} kcal</strong></div>
      <div><small>${T("daily_protein")}</small><strong>${plan.protein} g</strong></div>
      <div><small>${T("daily_carbs")}</small><strong>${plan.carbs} g</strong></div>
      <div><small>${T("daily_fat")}</small><strong>${plan.fat} g</strong></div>
      <div><small>${T("tdee_label")}</small><strong>${fmt(plan.tdee)} kcal</strong></div>`;
    out.append(kv);

    plan.warnings.forEach(w => {
      const msg = w.key === "too_fast" ? T("warn_too_fast", { months: w.months })
        : w.key === "too_fast_gain" ? T("warn_too_fast_gain", { months: w.months })
        : T("warn_floor", { floor: w.floor });
      out.append(notice("warning", msg));
    });

    const change = plan.weeklyChangeKg;
    const summary = document.createElement("p");
    summary.className = "secondary-text small";
    summary.textContent = `${T("weekly_change")}: ${change > 0 ? "+" : ""}${change} kg · ${T("end_weight")}: ${plan.expectedEndWeightKg} kg`;
    out.append(summary);

    const h1 = document.createElement("h3"); h1.textContent = T("month_path");
    const wrap = document.createElement("div"); wrap.className = "scroll-x";
    const table = document.createElement("table"); table.className = "table";
    table.innerHTML = `<thead><tr><th>${T("month")}</th><th>${T("weight")}</th><th>${T("daily_calories")}</th></tr></thead>`;
    const tbody = document.createElement("tbody");
    plan.path.forEach(r => {
      const tr_ = document.createElement("tr");
      tr_.innerHTML = `<td>${r.month}</td><td>${r.weightKg} kg</td><td>${fmt(plan.calories)} kcal</td>`;
      tbody.append(tr_);
    });
    table.append(tbody);
    wrap.append(table);
    out.append(h1, wrap);

    const h2 = document.createElement("h3"); h2.textContent = T("meal_split");
    const split = document.createElement("table"); split.className = "table";
    split.innerHTML = MEALS.map(k => `<tr><td>${T(k)}</td><td>${fmt(plan.meals[k])} kcal</td></tr>`).join("");
    out.append(h2, split);

    const tip = document.createElement("p");
    tip.className = "secondary-text small";
    tip.textContent = plan.goal === "fat_loss" ? T("tips_fat_loss") : T("tips_gain");
    const disc = document.createElement("p");
    disc.className = "caption";
    disc.textContent = T("disclaimer");
    const use = document.createElement("button");
    use.type = "button";
    use.className = "btn btn-primary btn-block";
    use.textContent = T("save_targets");
    use.onclick = () => {
      Store.set({ calorieTarget: plan.calories, proteinTarget: plan.protein });
      showTab("home");
      toast(T("toast_saved"));
      MikoPet.say(T("saved"), 2500);
    };
    out.append(tip, disc, use);
  }

  /* ---------- BMI ---------- */
  function checkBMI(e) {
    e.preventDefault();
    const h = Number($("bmiH").value), w = Number($("bmiW").value);
    const out = $("bmiResult");
    out.innerHTML = "";
    if (!(h >= 100 && h <= 230) || !(w >= 25 && w <= 250)) { out.append(notice("danger", T("err_fill"))); return; }
    const bmi = bmiOf(w, h);
    const cat = bmiCategory(bmi);
    const label = cat.key === "under" ? T("bmi_under") : cat.key === "normal" ? T("bmi_normal") : cat.key === "over" ? T("bmi_over") : T("bmi_obese");
    const tagClass = cat.key === "under" ? "under" : cat.key === "normal" ? "normal" : cat.key === "over" ? "over" : "obese";
    const asianLabel = { under: T("bmi_under"), normal: T("bmi_normal"), over: T("bmi_over"), obese1: T("bmi_obese1"), obese2: T("bmi_obese2") }[cat.asianKey];
    const pos = Math.max(0, Math.min(100, (bmi - 15) / 25 * 100));
    out.innerHTML = `
      <div class="summary-top"><div><small class="caption">${T("bmi_value")}</small><div class="big">${bmi.toFixed(1)}</div></div>
        <span class="bmi-tag ${tagClass}">${label}</span></div>
      <div class="bmi-scale" aria-hidden="true"><span class="seg-a"></span><span class="seg-b"></span><span class="seg-c"></span><span class="seg-d"></span><span class="seg-e"></span><span class="bmi-marker" style="left:${pos}%"></span></div>
      <p class="small"><b>${T("bmi_asian")}:</b> ${asianLabel}</p>
      <p class="caption">${T("bmi_asian_note")}</p>`;
    Store.set({ profile: { ...(S.profile || {}), heightCm: h, weightKg: w } });
    S = Store.get();
  }

  /* ---------- chat & voice ---------- */
  function addBubble(who, text) {
    const b = document.createElement("div");
    b.className = "msg " + who;
    b.textContent = text;
    $("chatLog").append(b);
    $("chatLog").scrollTop = $("chatLog").scrollHeight;
  }

  function speakIfOn(text) { if (voiceOn) MikoChat.speak(text, lang); }

  function sendChat(text) {
    text = (text || "").trim();
    if (!text) return;
    addBubble("user", text);
    const ctx = { totals: Store.todayTotals(), calorieTarget: todayTarget(), proteinTarget: S.proteinTarget };
    const reply = MikoChat.reply(text, lang, ctx);
    addBubble("miko", reply);
    if (MikoChat.intentOf(text) === "hi") MikoPet.reactWave();
    if (voiceOn && MikoChat.canSpeak()) {
      // The bubble follows the voice, word by word
      const sync = MikoPet.talk(reply, { voice: true });
      MikoChat.speak(reply, lang, c => sync.onBoundary(c), () => sync.finish());
    } else {
      MikoPet.talk(reply);
    }
    $("chatInput").value = "";
    MikoPet.stopPeep();
  }

  function setVoice(on) {
    voiceOn = on;
    Store.set({ petMuted: !on });
    if (!on) MikoChat.stopSpeaking();
    updateVoiceIcons();
  }

  function startMic() {
    if (!MikoChat.canListen()) { addBubble("miko", T("voice_unsupported")); return; }
    const btn = $("micBtn");
    btn.classList.add("on");
    btn.innerHTML = icon("stop");
    MikoChat.listen(lang, text => sendChat(text), () => {
      btn.classList.remove("on");
      btn.innerHTML = icon("mic");
    });
  }

  /* ---------- Miko visibility, look and streak rewards ---------- */
  function setPetVisible(on) {
    $("petWrap").hidden = !on;
    $("petShow").hidden = on;
    $("petSetting").checked = on;
    Store.set({ petHidden: !on });
  }

  function startPet() {
    const ok = MikoPet.init($("petCanvas"), $("petBubble"));
    if (!ok) {
      $("petCanvas").hidden = true;
      $("petFallback").hidden = false;
    }
    MikoPet.setLook(allowedLook(S.look));
    setPetVisible(!S.petHidden);
    setTimeout(() => {
      MikoPet.say(`${T(greetingKey())} ${T("pet_intro")}`, 5000);
      MikoPet.reactWave();
    }, 900);
  }

  function allowedLook(id) {
    const ok = Features.unlockedLooks(streakNow());
    return ok.includes(id) ? id : "classic";
  }

  function renderLookOptions() {
    const streak = streakNow();
    const sel = $("lookSelect");
    sel.innerHTML = "";
    Features.LOOKS.forEach(l => {
      const o = document.createElement("option");
      const ok = streak >= l.streak;
      o.value = l.id;
      o.textContent = ok ? T("look_" + l.id) : `${T("look_" + l.id)} · ${T("look_locked", { days: l.streak })}`;
      o.disabled = !ok;
      sel.append(o);
    });
    sel.value = allowedLook(S.look);
    const next = Features.nextLook(streak);
    $("lookHint").textContent = `${streak ? T("streak", { n: streak }) : T("streak_none")}${next ? " · " + T("streak_next", { n: next.streak }) : ""}`;
  }

  // Announce a newly unlocked look as the streak grows
  function checkUnlocks() {
    const now = Features.unlockedLooks(streakNow());
    if (lastUnlocked.length && now.length > lastUnlocked.length) {
      const id = now.find(x => !lastUnlocked.includes(x));
      const msg = `${T("look_unlocked")}: ${T("look_" + id)}`;
      toast(msg);
      MikoPet.say(msg, 3500);
      MikoPet.reactHappy();
    }
    lastUnlocked = now;
    renderLookOptions();
  }

  /* ---------- reminders (alerts fire while the app is open or in the background) ---------- */
  const REMIND_SLOTS = [
    { id: "lunch", at: 12.5, when: () => !entriesFor("lunch").length, title: "reminder_lunch", body: "reminder_lunch_hint" },
    { id: "dinner", at: 19.5, when: () => !entriesFor("dinner").length, title: "reminder_dinner", body: "reminder_dinner_hint" },
    { id: "water11", at: 11, when: () => Store.todayWater() < S.waterTargetMl / 2, title: "reminder_water", body: "reminder_water_hint" },
    { id: "water15", at: 15, when: () => Store.todayWater() < S.waterTargetMl / 2, title: "reminder_water", body: "reminder_water_hint" },
    { id: "water19", at: 19, when: () => Store.todayWater() < S.waterTargetMl / 2, title: "reminder_water", body: "reminder_water_hint" }
  ];

  function checkReminders() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    S = Store.get();
    REMIND_SLOTS.forEach(slot => {
      if (hour < slot.at || hour >= slot.at + 0.5) return;       // fire in the half hour after the time
      if (Store.wasReminded(slot.id) || !slot.when()) return;
      const title = T("app_name_alert") + " · " + T(slot.title);
      const body = T(slot.body, { ml: fmt(Store.todayWater()), target: fmt(S.waterTargetMl) });
      Store.markReminded(slot.id);
      const opts = { body, icon: "icon.svg", tag: slot.id };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(reg => reg.showNotification(title, opts)).catch(() => new Notification(title, opts));
      } else {
        new Notification(title, opts);
      }
      if (!document.hidden) { MikoPet.say(body, 4000); }
    });
  }

  function updateNotifyStatus() {
    const btn = $("notifyEnable");
    const status = $("notifyStatus");
    if (!("Notification" in window)) {
      status.textContent = T("notify_unsupported");
      btn.hidden = true;
      return;
    }
    const perm = Notification.permission;
    if (perm === "granted") { status.textContent = T("notify_on"); btn.hidden = true; }
    else if (perm === "denied") { status.textContent = T("notify_blocked"); btn.hidden = true; }
    else { status.textContent = T("notify_enable"); btn.hidden = false; }
  }

  function openReminders() {
    const list = $("notifyList");
    list.innerHTML = "";
    const items = [];
    const water = Store.todayWater();
    if (water < S.waterTargetMl) items.push({ icon: "drop", title: T("reminder_water"), sub: T("reminder_water_hint", { ml: fmt(water), target: fmt(S.waterTargetMl) }), run: () => changeWater(WATER_STEP) });
    if (!entriesFor("lunch").length) items.push({ icon: "flame", title: T("reminder_lunch"), sub: T("reminder_lunch_hint"), run: () => startAddFor("lunch") });
    if (!entriesFor("dinner").length) items.push({ icon: "moon", title: T("reminder_dinner"), sub: T("reminder_dinner_hint"), run: () => startAddFor("dinner") });
    if (!items.length) {
      list.innerHTML = `<div class="empty">${icon("check", "lg")}<p>${T("no_reminders")}</p></div>`;
    }
    items.forEach(it => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "row row-btn";
      b.innerHTML = `<span class="thumb">${icon(it.icon)}</span><span class="grow"><strong>${it.title}</strong><small>${it.sub}</small></span>${icon("chevron", "sm")}`;
      b.onclick = () => { $("notifyDialog").close(); it.run(); };
      list.append(b);
    });
    $("notifyDialog").showModal();
  }

  /* ---------- export ---------- */
  function exportCSV() {
    const csv = Features.toCSV(Store.get().meals, Store.get().weights);
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `myfit-${today()}.csv`;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // A printable report (last 30 days) that the browser can save as PDF
  function exportPDF() {
    S = Store.get();
    const days = daysBack(30).reverse();
    const rows = days.filter(d => d.count > 0).map(d => `<tr><td>${d.key}</td><td>${Math.round(d.kcal)}</td><td>${Math.round(d.protein)}</td><td>${Math.round(d.carbs)}</td><td>${Math.round(d.fat)}</td><td>${S.weights[d.key] ?? ""}</td></tr>`).join("");
    const p = S.profile || {};
    const plan = S.plan ? `${fmt(S.plan.calories)} kcal · ${S.plan.protein} g protein · ${S.plan.carbs} g carbs · ${S.plan.fat} g fat` : "—";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>MyFit AI report</title>
      <style>body{font:14px/1.5 system-ui,sans-serif;margin:32px;color:#1a1f1c}h1{font-size:22px;margin:0 0 4px}
      table{width:100%;border-collapse:collapse;margin-top:16px}th,td{text-align:right;padding:6px 8px;border-bottom:1px solid #e2e7e4}
      th:first-child,td:first-child{text-align:left}small{color:#56605a}</style></head><body>
      <h1>MyFit AI · ${new Date().toLocaleDateString()}</h1>
      <small>${p.sex ? esc(p.sex) + " · " + p.age + " y · " + p.heightCm + " cm" : ""}</small>
      <p><strong>Plan:</strong> ${esc(plan)}</p>
      <table><thead><tr><th>Date</th><th>kcal</th><th>Protein g</th><th>Carbs g</th><th>Fat g</th><th>Weight kg</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='6'>No meals logged in the last 30 days.</td></tr>"}</tbody></table>
      <p><small>General guide only, not medical advice.</small></p>
      <script>window.onload=function(){setTimeout(function(){window.print()},200)}<\/script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) { toast(T("err_fill")); return; }
    w.document.write(html);
    w.document.close();
  }

  /* ---------- confirm ---------- */
  function confirmDo(title, text, action) {
    $("confirmTitle").textContent = title;
    $("confirmText").textContent = text;
    confirmAction = action;
    $("confirmDialog").showModal();
  }

  /* ---------- language ---------- */
  function setLang(next) {
    lang = next;
    Store.set({ lang });
    S = Store.get();
    applyI18n();
    fillPlanForm();
    fillAllFoods();
    if (S.plan && $("planResult").childElementCount) renderPlan(S.plan);
    if (activeTab === "home") renderHome();
    if (activeTab === "stats") renderStats();
    if (activeTab === "scan") renderScanner();
    if (mealDialogKey) renderMealDialog();
  }

  /* ---------- day rollover ---------- */
  // When the date changes (midnight, or the app is opened the next day), the day view empties.
  // Yesterday's meals stay saved and show in the "Yesterday" card and the statistics.
  function checkDay() {
    const now = today();
    if (now === currentDay) return;
    currentDay = now;
    Store.basketClear();
    pendingMeal = null;
    applyDates();
    renderHome();
    if (activeTab === "stats") renderStats();
    toast(T("new_day"));
    MikoPet.say(T("new_day"), 3500);
  }

  /* ---------- wire up ---------- */
  function wire() {
    document.querySelectorAll("[data-tab]").forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
    document.querySelectorAll("[data-close]").forEach(b => { b.onclick = () => b.closest("dialog").close(); });
    document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));

    $("langSelect").onchange = e => setLang(e.target.value);
    $("notifyBtn").onclick = openReminders;
    $("settingsBtn").onclick = () => showTab("settings");
    $("settingsBack").onclick = () => showTab(settingsFrom || "profile");
    $("meForm").onsubmit = saveMe;
    $("mePhotoBtn").onclick = () => $("mePhoto").click();
    $("mePhoto").onchange = onMePhoto;
    $("meRemovePhoto").onclick = removeMePhoto;

    $("rangeWeek").onclick = () => setRange(7);
    $("rangeMonth").onclick = () => setRange(30);
    $("yesterdayBtn").onclick = () => { setRange(7); showTab("stats"); };
    $("basketBanner").onclick = () => showTab("scan");

    $("activityAdd").onclick = openActivityDialog;
    $("activityForm").onsubmit = saveActivityDraft;
    $("actMinus").onclick = () => stepActivityMinutes(-1);
    $("actPlus").onclick = () => stepActivityMinutes(1);
    $("actIntensity").onchange = e => {
      if (!actDraft) return;
      actDraft.met = INTENSITY_MET[e.target.value] || INTENSITY_MET.moderate;
      renderActivityDraft();
    };
    $("waterMinus").onclick = () => changeWater(-WATER_STEP);
    $("waterPlus").onclick = () => changeWater(WATER_STEP);

    $("foodSearch").oninput = renderSearch;
    $("takePhotoBtn").onclick = () => $("photoCamera").click();
    $("galleryBtn").onclick = () => $("photoGallery").click();
    $("photoCamera").onchange = onPhotoPicked;
    $("photoGallery").onchange = onPhotoPicked;
    $("scanCamera").onclick = () => $("photoCamera").click();
    $("scanGallery").onclick = () => $("photoGallery").click();
    $("addBtn").onclick = () => openCustom("");
    $("allFoods").onchange = e => {
      const f = FOOD_BY_ID(e.target.value);
      if (f) { $("scanDialog").close(); openFoodDialog(f, scanPhoto); }
    };

    $("basketSave").onclick = saveBasket;
    $("basketClear").onclick = () => { Store.basketClear(); renderScanner(); renderHome(); };

    $("barcodeLookup").onclick = () => lookupBarcode($("barcodeCode").value);
    $("barcodeCode").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); lookupBarcode($("barcodeCode").value); } };
    $("barcodePhotoBtn").onclick = () => $("barcodePhoto").click();
    $("barcodePhoto").onchange = onBarcodePhoto;

    $("portionMinus").onclick = () => stepPortion(-1);
    $("portionPlus").onclick = () => stepPortion(1);
    $("favToggle").onclick = () => {
      if (!dlg.food) return;
      const on = Store.toggleFavourite(dlg.food.id);
      renderPortion();
      renderQuick();
      toast(on ? T("fav_add") : T("fav_remove"));
    };
    $("foodForm").addEventListener("submit", saveFood);
    $("mealDialogAdd").onclick = () => { $("mealDialog").close(); startAddFor(mealDialogKey); };

    $("weightForm").addEventListener("submit", saveWeight);
    $("weightUpdatePlan").onclick = updatePlanWithWeight;

    $("planForm").addEventListener("submit", makePlan);
    $("bmiForm").addEventListener("submit", checkBMI);

    $("chatForm").addEventListener("submit", e => { e.preventDefault(); sendChat($("chatInput").value); });
    // Miko peeps over the chat box while the user types, and stops once they pause
    $("chatInput").addEventListener("input", () => {
      if ($("chatInput").value.trim()) MikoPet.peepAt($("chatInput")); else MikoPet.stopPeep();
    });
    $("chatInput").addEventListener("blur", () => MikoPet.stopPeep());
    $("micBtn").onclick = () => { if ($("micBtn").classList.contains("on")) MikoChat.stopListening(); else startMic(); };
    $("voiceToggle").onclick = () => setVoice(!voiceOn);
    $("voiceSetting").onchange = e => setVoice(e.target.checked);

    document.querySelectorAll("[data-theme-choice]").forEach(b => {
      b.onclick = () => { Store.set({ theme: b.dataset.themeChoice }); S = Store.get(); applyDisplay(); };
    });
    $("autoAdjustSetting").onchange = e => { Store.set({ autoAdjust: e.target.checked }); S = Store.get(); renderHome(); toast(T("toast_saved")); };
    $("largeTextSetting").onchange = e => { Store.set({ textSize: e.target.checked ? "large" : "normal" }); S = Store.get(); applyDisplay(); };
    $("lookSelect").onchange = e => {
      const id = allowedLook(e.target.value);
      Store.set({ look: id });
      S = Store.get();
      MikoPet.setLook(id);
      renderLookOptions();
    };
    $("notifyEnable").onclick = () => {
      if (!("Notification" in window)) { toast(T("notify_unsupported")); return; }
      Notification.requestPermission().then(() => { updateNotifyStatus(); checkReminders(); });
    };
    $("exportCsv").onclick = exportCSV;
    $("exportPdf").onclick = exportPDF;

    $("petSetting").onchange = e => setPetVisible(e.target.checked);
    $("petShow").onclick = () => setPetVisible(true);
    $("petMinimise").onclick = () => setPetVisible(false);
    $("petCanvas").onclick = () => { MikoPet.tap(); MikoPet.say(T("pet_hello"), 1800); };

    $("resetToday").onclick = () => confirmDo(T("confirm_reset_title"), T("confirm_reset_text"), () => {
      const day = today();
      const water = { ...Store.get().water };
      delete water[day];
      Store.set({ meals: Store.get().meals.filter(m => m.date !== day), water });
      renderHome();
      toast(T("toast_reset"));
    });
    $("eraseAll").onclick = () => confirmDo(T("confirm_erase_title"), T("confirm_erase_text"), () => {
      Store.set({ profile: null, plan: null, meals: [], water: {}, weights: {}, basket: { meal: null, items: [] }, calorieTarget: 2000, proteinTarget: 120, look: "classic" });
      S = Store.get();
      MikoPet.setLook("classic");
      fillPlanForm();
      $("planResult").innerHTML = "";
      $("bmiResult").innerHTML = "";
      renderHome();
      toast(T("toast_erased"));
    });
    $("confirmOk").onclick = () => {
      $("confirmDialog").close();
      if (confirmAction) confirmAction();
      confirmAction = null;
    };

    document.addEventListener("keydown", e => { if (e.key === "Escape") document.querySelectorAll("dialog[open]").forEach(d => d.close()); });
  }

  function fillPlanIfAny() { fillPlanForm(); if (S.plan) renderPlan(S.plan); }

  function init() {
    if (!S.lang) S = Store.set({ lang: "en" });
    lang = S.lang;
    applyDisplay();
    applyI18n();
    wire();
    fillPlanIfAny();
    fillAllFoods();
    lastUnlocked = Features.unlockedLooks(streakNow());
    addBubble("miko", T("hi_reply"));
    showTab("home");
    startPet();
    renderLookOptions();
    updateNotifyStatus();
    setInterval(checkDay, 30000);
    setInterval(checkReminders, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { checkDay(); checkReminders(); } });
    checkReminders();
    if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
  }

  init();
})();
