/* Flat food illustrations, one per food family, drawn as SVG on a 48 px grid.
   Used where a food has no photo. A photo the user took (scan) always wins. */
const FoodArt = (() => {
  const C = {
    rice: "#F7F1E3", riceShade: "#E6DCC6", plate: "#FFFFFF", plateRim: "#E2E7E4",
    curry: "#D9642C", curryDark: "#A7431A", dhal: "#E9B33B", green: "#6FAE4B", greenDark: "#3E7A2A",
    bread: "#E9C27D", breadDark: "#C8914A", egg: "#FFF8EC", yolk: "#F5B52E", brown: "#9C5A2E",
    fish: "#E8A37A", prawn: "#F28B6B", meat: "#B5562A", white: "#FBFBF9", dark: "#3A2A22",
    fruitY: "#F6C52B", fruitO: "#FF8A3D", fruitG: "#7DBE4E", fruitR: "#E8474A", fruitP: "#F2A7B8",
    milk: "#FFFFFF", tea: "#C9975A", cola: "#4B2A1E", coco: "#F3F7EE", pizzaC: "#F3B94E", chick: "#D68B45"
  };

  const wrap = inner => `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">${inner}</svg>`;
  const plate = `<ellipse cx="24" cy="30" rx="19" ry="8" fill="${C.plate}" stroke="${C.plateRim}" stroke-width="1.5"/>`;
  const bowl = (c) => `<path d="M7 22h34c0 9-7 14-17 14S7 31 7 22z" fill="${c}"/><ellipse cx="24" cy="22" rx="17" ry="4" fill="${C.plate}" stroke="${C.plateRim}"/>`;
  const glass = (c, top) => `<path d="M13 12h22l-2.5 28h-17z" fill="${C.milk}" stroke="${C.plateRim}" stroke-width="1.5"/><path d="M14.4 22h19.2l-1.6 16.5h-16z" fill="${c}"/>${top || ""}`;
  const disc = (c, dots) => `<ellipse cx="24" cy="26" rx="17" ry="13" fill="${c}"/>${dots ? dots : ""}`;
  const fruit = (c, leaf) => `<circle cx="24" cy="27" r="14" fill="${c}"/><path d="M24 13c0-3 2-5 5-5-1 3-2 5-5 5z" fill="${C.greenDark}"/>${leaf || ""}`;

  // Each entry: id prefixes or exact ids mapped to an SVG body
  const byId = {
    rice_white: plate + `<path d="M11 28c0-9 6-15 13-15s13 6 13 15z" fill="${C.rice}" stroke="${C.riceShade}"/>`,
    rice_red: plate + `<path d="M11 28c0-9 6-15 13-15s13 6 13 15z" fill="#E7A88A" stroke="#C97E5F"/>`,
    rice_curry: plate + `<path d="M11 28c0-9 6-15 13-15s13 6 13 15z" fill="${C.rice}"/><circle cx="32" cy="24" r="6" fill="${C.curry}"/><circle cx="20" cy="26" r="4" fill="${C.green}"/>`,
    kottu: plate + `<path d="M12 26h24l-3 6H15z" fill="${C.bread}"/><path d="M14 22h20" stroke="${C.meat}" stroke-width="3" stroke-linecap="round"/>`,
    roti: disc(C.bread, `<circle cx="18" cy="24" r="1.2" fill="${C.breadDark}"/><circle cx="26" cy="28" r="1.2" fill="${C.breadDark}"/>`),
    egg_hopper: `<path d="M9 30c0-9 6-16 15-16s15 7 15 16c0 3-7 5-15 5S9 33 9 30z" fill="${C.bread}"/><circle cx="24" cy="26" r="5" fill="${C.yolk}"/>`,
    string_hoppers: `<path d="M12 22c4-6 20-6 24 0M12 26c4-6 20-6 24 0M12 30c4-6 20-6 24 0" fill="none" stroke="${C.rice}" stroke-width="3" stroke-linecap="round"/>` + plate.replace("cy=\"30\"", "cy=\"34\""),
    pittu: `<rect x="12" y="16" width="24" height="18" rx="9" fill="#E6D2A8"/><circle cx="18" cy="24" r="1.3" fill="#B8985C"/><circle cx="26" cy="22" r="1.3" fill="#B8985C"/>`,
    dhal: bowl(C.dhal),
    chicken_curry: bowl(C.curry) + `<circle cx="20" cy="22" r="3.5" fill="${C.chick}"/><circle cx="29" cy="23" r="3" fill="${C.chick}"/>`,
    beef_curry: bowl(C.curryDark) + `<circle cx="21" cy="22" r="3" fill="${C.meat}"/><circle cx="29" cy="22" r="2.6" fill="${C.meat}"/>`,
    fish_curry: bowl(C.fish) + `<path d="M17 21c3-3 8-3 11 0-3 3-8 3-11 0z" fill="#F7C7A5"/>`,
    prawn_curry: bowl(C.prawn) + `<circle cx="20" cy="22" r="2.5" fill="#FFD0B8"/><circle cx="28" cy="21" r="2.5" fill="#FFD0B8"/>`,
    veg_curry: bowl(C.green) + `<circle cx="22" cy="22" r="2" fill="#F3E08A"/>`,
    jackfruit_curry: bowl("#B9A23B") + `<circle cx="20" cy="22" r="2.4" fill="#E8D66A"/>`,
    kadala: bowl("#8A5A2B"),
    coconut_sambol: `<ellipse cx="24" cy="28" rx="16" ry="9" fill="#A9643C"/><ellipse cx="24" cy="26" rx="15" ry="8" fill="#C9854F"/><circle cx="18" cy="25" r="1" fill="#F4E2C8"/><circle cx="26" cy="27" r="1" fill="#F4E2C8"/>`,
    vadai: disc("#C98A3F", `<circle cx="24" cy="26" r="4" fill="#E0AD64"/>`),
    samosa: `<path d="M10 34L24 10l14 24z" fill="#D39A4A"/><path d="M24 10l-7 24M24 10l7 24" stroke="#B57A33" stroke-width="1"/>`,
    marie_biscuit: `<circle cx="24" cy="26" r="14" fill="#F3E2C0" stroke="#D9BF8E"/><circle cx="24" cy="26" r="8" fill="none" stroke="#D9BF8E" stroke-dasharray="2 2"/>`,
    egg_boiled: `<ellipse cx="24" cy="27" rx="11" ry="14" fill="${C.egg}" stroke="#E4D7C0"/>`,
    chicken_breast: `<path d="M10 26c0-6 6-9 14-9s14 3 14 9-6 9-14 9-14-3-14-9z" fill="#F2C7A5"/><path d="M16 22c3 2 6 2 10 0" stroke="#D9A07A" fill="none"/>`,
    whey_shake: glass("#F3E3C7"),
    fried_chicken: `<path d="M14 18c4-6 16-6 20 2 3 6-1 14-8 16-7 2-14-2-14-8 0-3 1-7 2-10z" fill="${C.chick}"/>`,
    burger: `<path d="M10 20c0-6 6-10 14-10s14 4 14 10z" fill="${C.bread}"/><rect x="10" y="22" width="28" height="3" rx="1.5" fill="${C.green}"/><rect x="10" y="25" width="28" height="4" rx="2" fill="${C.meat}"/><path d="M10 31h28v2c0 2-2 3-4 3H14c-2 0-4-1-4-3z" fill="${C.bread}"/>`,
    pizza: `<path d="M8 14h32L24 40z" fill="${C.pizzaC}"/><path d="M8 14h32" stroke="#E9A23B" stroke-width="2"/><circle cx="20" cy="22" r="2.5" fill="${C.fruitR}"/><circle cx="28" cy="23" r="2.5" fill="${C.fruitR}"/>`,
    fries: `<path d="M13 18h22l-3 22H16z" fill="#E4C86A"/><path d="M17 18v-6M22 18v-8M27 18v-6M31 18v-4" stroke="#E4C86A" stroke-width="2.5" stroke-linecap="round"/>`,
    noodles: bowl("#F2D27A") + `<path d="M14 22c4-4 6 4 10 0s6 4 10 0" stroke="#D9A94A" fill="none" stroke-width="1.5"/>`,
    pasta: bowl("#F4D58A") + `<path d="M14 21c4-3 6 3 10 0s6 3 10 0" stroke="#D9A94A" fill="none" stroke-width="2"/>`,
    banana: `<path d="M12 18c4 16 16 24 26 18-4 4-14 4-20-2s-8-12-6-16z" fill="${C.fruitY}"/>`,
    mango: fruit(C.fruitO),
    papaya: fruit("#F7A24E", `<circle cx="24" cy="27" r="4" fill="#3B2A20"/>`),
    apple: fruit(C.fruitR),
    milk: glass("#F7F7F2"),
    yogurt: `<path d="M12 20h24l-3 18H15z" fill="#FFFFFF" stroke="${C.plateRim}" stroke-width="1.5"/><path d="M12 20c6-3 18-3 24 0" fill="#F8F4EA"/>`,
    milk_tea: glass(C.tea),
    cola: glass(C.cola),
    coconut_water: `<path d="M12 22c0-8 6-12 12-12s12 4 12 12c0 9-5 14-12 14s-12-5-12-14z" fill="${C.coco}" stroke="${C.plateRim}"/><path d="M24 10c-1-4 2-6 5-5" stroke="${C.greenDark}" stroke-width="2" fill="none"/>`,
    oats: bowl("#E8D7B0") + `<circle cx="20" cy="22" r="1.5" fill="#B99B68"/><circle cx="27" cy="22" r="1.5" fill="#B99B68"/>`,
    bread: `<rect x="11" y="16" width="26" height="22" rx="10" fill="#F1D7A4" stroke="#D7B274"/>`,
    peanuts: `<ellipse cx="18" cy="26" rx="6" ry="4.5" fill="#D9A46A"/><ellipse cx="29" cy="24" rx="6" ry="4.5" fill="#C98E52"/><ellipse cx="24" cy="31" rx="6" ry="4.5" fill="#E0B07A"/>`,
    almonds: `<ellipse cx="18" cy="26" rx="4" ry="6" fill="#D7B07F" transform="rotate(-20 18 26)"/><ellipse cx="29" cy="24" rx="4" ry="6" fill="#C89B67" transform="rotate(25 29 24)"/><ellipse cx="25" cy="32" rx="4" ry="6" fill="#E2C195" transform="rotate(5 25 32)"/>`
  };

  // Fallbacks by category when a food has no drawing of its own
  const byCat = {
    staple: plate + `<path d="M12 28c0-7 5-12 12-12s12 5 12 12z" fill="${C.rice}"/>`,
    meal: plate + `<path d="M12 28c0-7 5-12 12-12s12 5 12 12z" fill="${C.rice}"/>`,
    curry: bowl(C.curry),
    side: bowl("#C9854F"),
    snack: disc("#D9A46A", ""),
    protein: `<ellipse cx="24" cy="27" rx="12" ry="14" fill="${C.egg}"/>`,
    fast: `<path d="M10 20c0-6 6-10 14-10s14 4 14 10z" fill="${C.bread}"/><path d="M10 31h28v2H10z" fill="${C.bread}"/>`,
    fruit: fruit(C.fruitG),
    dairy: glass(C.milk),
    drink: glass("#8FC3E8")
  };

  function svg(food) {
    if (!food) return wrap(`<circle cx="24" cy="24" r="12" fill="${C.plate}"/>`);
    const body = byId[food.id] || byCat[food.cat] || byCat.staple;
    return wrap(body);
  }

  return { svg };
})();

if (typeof module !== "undefined") module.exports = { FoodArt };
