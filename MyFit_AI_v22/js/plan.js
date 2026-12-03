/* Nutrition maths: BMI, BMR/TDEE, and a month-by-month fat-loss or weight-gain plan.
   These are standard estimates. They are not medical advice. */

const ACTIVITY = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725
};

const KCAL_PER_KG = 7700; // approx energy in 1 kg of body tissue

function bmiOf(weightKg, heightCm) {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

// WHO categories, with the Asian-Pacific cut-offs shown as a second opinion
function bmiCategory(bmi) {
  if (bmi < 18.5) return { key: "under", asianKey: "under" };
  if (bmi < 23) return { key: "normal", asianKey: "normal" };
  if (bmi < 25) return { key: "normal", asianKey: "over" };
  if (bmi < 30) return { key: "over", asianKey: "obese1" };
  return { key: "obese", asianKey: "obese2" };
}

// Mifflin-St Jeor basal metabolic rate
function bmr({ sex, age, heightCm, weightKg }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "female" ? base - 161 : base + 5;
}

function tdee(profile) {
  return bmr(profile) * (ACTIVITY[profile.activity] || 1.375);
}

/**
 * Build a plan.
 * profile: { sex, age, heightCm, weightKg, activity }
 * goal: "fat_loss" | "gain_weight"
 * targetWeightKg: desired weight at the end
 * months: 1..24
 */
function buildPlan({ profile, goal, targetWeightKg, months }) {
  const warnings = [];
  const w0 = profile.weightKg;
  const weeks = months * 4.345;
  const maintenance = tdee(profile);
  const floor = profile.sex === "female" ? 1200 : 1500;
  const change = targetWeightKg - w0; // negative = loss, positive = gain

  let calories;
  let weeklyChange;
  let proteinPerKg;
  let fatPerKg = 0.8;

  if (goal === "fat_loss") {
    if (change >= 0) throw new Error("target_not_lower");
    weeklyChange = change / weeks; // negative kg/week
    const maxWeeklyLoss = 0.01 * w0; // ~1% body weight per week upper guide
    if (-weeklyChange > maxWeeklyLoss) {
      const safeMonths = Math.ceil((-change / maxWeeklyLoss) / 4.345);
      warnings.push({ key: "too_fast", months: safeMonths });
      weeklyChange = -maxWeeklyLoss;
    }
    const deficit = Math.min(1000, -weeklyChange * KCAL_PER_KG / 7);
    calories = maintenance - deficit;
    if (calories < floor) {
      calories = floor;
      warnings.push({ key: "floor", floor });
    }
    proteinPerKg = 2.0;
  } else {
    if (change <= 0) throw new Error("target_not_higher");
    weeklyChange = change / weeks;
    const maxWeeklyGain = 0.5; // lean gain guide
    if (weeklyChange > maxWeeklyGain) {
      const safeMonths = Math.ceil((change / maxWeeklyGain) / 4.345);
      warnings.push({ key: "too_fast_gain", months: safeMonths });
      weeklyChange = maxWeeklyGain;
    }
    const surplus = Math.min(500, weeklyChange * KCAL_PER_KG / 7);
    calories = maintenance + surplus;
    proteinPerKg = 1.8;
  }

  calories = Math.round(calories);
  const protein = Math.round(proteinPerKg * w0);
  const fat = Math.round(fatPerKg * w0);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  // Month-by-month path (linear)
  const path = [];
  const usedWeeklyChange = weeklyChange;
  for (let m = 1; m <= months; m++) {
    const w = w0 + usedWeeklyChange * m * 4.345;
    path.push({
      month: m,
      weightKg: round1(goal === "fat_loss" ? Math.max(w, targetWeightKg) : Math.min(w, targetWeightKg))
    });
  }

  const meals = splitMeals(calories);

  return {
    goal,
    months,
    bmr: Math.round(bmr(profile)),
    tdee: Math.round(maintenance),
    calories,
    protein,
    fat,
    carbs,
    weeklyChangeKg: round2(usedWeeklyChange),
    expectedEndWeightKg: round1(path.length ? path[path.length - 1].weightKg : w0),
    path,
    meals,
    warnings
  };
}

function splitMeals(total) {
  return {
    breakfast: Math.round(total * 0.25),
    lunch: Math.round(total * 0.35),
    dinner: Math.round(total * 0.30),
    snack: Math.round(total * 0.10)
  };
}

function round1(x) { return Math.round(x * 10) / 10; }
function round2(x) { return Math.round(x * 100) / 100; }

if (typeof module !== "undefined") {
  module.exports = { ACTIVITY, bmiOf, bmiCategory, bmr, tdee, buildPlan, splitMeals };
}
