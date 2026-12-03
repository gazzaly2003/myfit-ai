/* Carbohydrate and fat per 100 g (or 100 ml), added to FOOD_DB so every food shows all three macros.
   Estimates chosen so that 4·protein + 4·carbs + 9·fat is close to the kcal already in foods.js.
   Check a real label when you can. */
const FOOD_MACROS = {
  rice_white: [28, 0.3], rice_red: [23, 1.0], rice_curry: [17, 5.5], kottu: [20, 8], roti: [42, 10],
  egg_hopper: [33, 8], string_hoppers: [36, 0.8], pittu: [28, 1.5], dhal: [13, 4.5], chicken_curry: [4, 9],
  beef_curry: [3, 11.5], fish_curry: [4, 7], prawn_curry: [3, 5], veg_curry: [10, 4], jackfruit_curry: [14, 5],
  kadala: [20, 5.5], coconut_sambol: [10, 22], vadai: [30, 17], samosa: [28, 14], marie_biscuit: [74, 11],
  egg_boiled: [1.1, 11], chicken_breast: [0, 3.6], whey_shake: [10, 4], fried_chicken: [10, 15], burger: [28, 13],
  pizza: [33, 10], fries: [41, 15], noodles: [25, 2], pasta: [31, 0.9], banana: [21, 0.3], mango: [14, 0.4],
  papaya: [10, 0.3], apple: [13, 0.2], milk: [4.8, 3.3], yogurt: [4.7, 3.3], milk_tea: [6, 1], cola: [10.6, 0],
  coconut_water: [3.5, 0.5], oats: [65, 7], bread: [49, 3.2], peanuts: [16, 45], almonds: [19, 47]
};

if (typeof FOOD_DB !== "undefined") {
  FOOD_DB.forEach(f => {
    const m = FOOD_MACROS[f.id] || [0, 0];
    f.carbs = m[0];
    f.fat = m[1];
  });
}

if (typeof module !== "undefined") module.exports = { FOOD_MACROS };
