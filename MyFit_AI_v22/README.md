# MyFit AI v2

A mobile-first fitness and nutrition web app (PWA) with the 3D companion **Miko**.

## What is included
- **Miko**: a 3D red-panda built in code with Three.js (`js/pet.js`). He floats on screen, waves, hangs off a calorie box, rolls, jumps, spins, and says "no, no, Master!" to high-calorie food.
- **Greetings** that change with the time of day: "Good morning / afternoon / evening, Master!"
- **Chat and voice** with Miko (`js/chat.js`). Works offline with typed questions. Voice input and output use the browser's speech features where available.
- **Three languages**: English, Sinhala (සිංහල) and Tamil (தமிழ்) for all screens, food names and Miko's replies.
- **Food scanner** (`js/scanner.js`): take or pick a photo and Miko suggests the food with MobileNet. You choose the portion (0.5 steps). Calories and protein are calculated from the food database.
- **Food search and custom food**: search Sri Lankan and common foods in any of the three languages, or add your own calories and protein.
- **Daily tracker**: calories left, protein, today's meals, and targets.
- **Plan** (`js/plan.js`): enter sex, age, height, weight, activity, goal (lose fat or gain lean weight), target weight and months. The app computes BMR (Mifflin-St Jeor), maintenance calories, daily calories, protein, fat and carbs, a month-by-month table, and a per-meal split. Unsafe speeds are flagged with a safer number of months. The plan can be saved as your targets.
- **BMI checker**: WHO categories, plus the Asian-Pacific cut-offs.

## Run it
1. Unzip the folder.
2. Start a local server from the folder, for example `python -m http.server 8000`.
3. Open http://localhost:8000 in a browser.

For a phone, host the folder on any HTTPS static host (GitHub Pages, Netlify) and use "Add to Home Screen". Offline use needs that HTTPS host.

## Tests
- `node tests/plan.test.js` checks the plan and BMI maths.

## Important limits
- **Food photo recognition is a guess.** MobileNet knows general objects (banana, pizza, burger). It does not know every Sri Lankan dish, so Miko shows his best guesses and you pick the right food. The model is downloaded the first time you scan.
- **Nutrition values are estimates** from standard food tables and are rounded. Check a real label when you can.
- **Plans are general guidance, not medical advice.** Check with a doctor before big diet changes.
- **Sinhala and Tamil text** was written by an AI. Please have a native speaker review it before publishing.
- **Miko's 3D model is procedural** (code-built, no Blender file). To use a Blender model, export it as `.glb` and replace the `buildPet()` function in `js/pet.js` with a GLTFLoader that loads it. The animation functions expect the same part names.
- **Data stays on this device** (browser local storage). Nothing syncs between devices yet.

## Next steps (planned)
- Exercise plans and workout schedules based on body type and body fat.
- Workout courses.
- A connected AI assistant for richer chat answers.
- Accounts and cloud sync.

## Version 4 changes
- **Design system:** see `docs/DESIGN_SYSTEM.md` (colour, type, spacing, buttons, icons, navigation, components). Every screen uses `styles.css` tokens only.
- **Screens:** Home, Statistics (7 and 30 days), Scanner, Miko chat, Profile (name and photo, plan, BMI) and a Settings screen opened from the gear icon (display, reminders, Miko, data). Every button and tab is wired.
- **Miko model:** `models/miko.glb` is built in Blender. Rebuild it with `tools/build_miko.py` (needs the Blender Python module: `pip install bpy`). Run `python tools/build_miko.py -- models/miko.glb`. If the model fails to load, the app falls back to the code-built Miko.
- **Photos:** food photos are not included. The app uses icons. To add photos, put them in `photos/` and link them from `js/foods.js`.

## Version 4 notes
- Offline caching uses the service worker `myfit-ai-v4`. Network-first, so updates show up on reload.

## v5 changes

- **Meals as a basket.** Pick several foods for one meal (for example 3 boiled eggs, rice and dhal), set the count with the stepper, then "Save meal".
- **Camera options.** "Take photo" opens the camera; "Choose from gallery" opens your photos. A photo you take is kept as the meal's thumbnail.
- **Daily history.** Each entry has its date. At midnight the day view empties, and yesterday stays saved in the Yesterday card and Statistics.
- **Carbs and fat** per food, shown with protein and kcal (`js/nutrients.js`). These are estimates; check a label when you can.
- **Favourites and recent foods** with one-tap quick add.
- **Weight log** with a trend line and "update my plan with this weight".
- **Barcode lookup** for packaged food through Open Food Facts. Photo of the barcode (where the browser supports BarcodeDetector) or type the number.
- **Sri Lankan suggestions** on Home, sized to what is left for the meal.
- **Reminders** that show as phone notifications once you turn them on (while the app is open or in the background on most phones).
- **Dark mode**, larger text, CSV and print/PDF export.
- **Miko** walks around the screen, drags, hangs from the calorie card, dances, naps, and unlocks colour looks with logging streaks.
- **Colour.** Vivid orange accent on black and white (`--brand-600`).

Not yet possible in a static app: cloud accounts and sync (needs a server), and reminders when the app is fully closed (needs a push server).

Tests: `node tests/plan.test.js`, `node tests/features.test.js`.

## v8 changes

- **Your name and photo** on Profile. Greetings on Home and Miko's speech use your name; with no name, "Master" is used.
- **Settings screen** opened from the gear icon in the top bar. Profile keeps your name and photo, plan and BMI.
- Service worker cache is `myfit-ai-v8`.
- Translation strings use `{name}` in place of "Master"; `tr()` fills it in (`js/i18n.js`).

## v9 changes

- **Miko model rebuilt** (`tools/build_miko.py`): bigger round head, white cheek ruffs and brow mask, large ears with brown insides, pale chest, bushy striped tail, fur-textured body. Rig names are unchanged. Stylised, not photoreal.
- **Bubble follows the voice.** When Miko speaks, each word appears as it is said, and the words that have an action play it at that moment. If the device gives no word timing, the words appear on a timer.
- **More word actions:** exercise words make Miko spin; healthy and happy words make him cheer.
- Typing in the chat still makes Miko peek over the box and drop back when you stop.
- Service worker cache is `myfit-ai-v9`.

## v10 changes

- **Cloud food scan (optional, free).** Set `foodAiEndpoint` in `js/config.js` to your proxy (see `tools/food-proxy/README.md`). A photo gives each food in it, with its portion, calories, carbs, protein, fat and vitamins, and an eat or limit verdict. Each food can be logged on its own, or all at once.
- Without a proxy, the on-device scanner works as before, and is still limited to general objects.
- Photos are resized to 768 px before upload, to make the scan faster.
- Service worker cache is `myfit-ai-v10`.

## v11 changes

- **Miko is now a cat** (`tools/build_cat.py` builds `models/miko.glb`): grey tabby with stripes, cream chest and paws, big blue eyes, pink pointed ears, whiskers and a ringed tail. The rig names are the same, so the existing moves still apply.
- **Play:** the cat bats a cotton ball across the screen, chases a mouse that runs away (the cat is quicker and pounces when it catches it), and sniffs buttons and cards by hopping up onto them.
- **More cat moves:** sniff, bat, pounce (crouch then spring), groom (paw to face), stretch (arched back and yawn). These come up at random while idle.
- Service worker cache is `myfit-ai-v11`.

## v12 changes

- **Miko's body follows the plan.** Each plan records the starting weight. The cat is fullest at the start and fit at the goal, based on your latest logged weight. For a gain plan it stays a healthy shape and fills out a little toward the goal. The shape is a "Chubby" shape key in `models/miko.glb`, built by `tools/build_cat.py`.
- **Softer look:** lighter coat, gentler fur, rosy cheeks.
- Service worker cache is `myfit-ai-v12`.

## v13 changes

- **Looks and feels like an app:** the header and tab bar stay still, only the content scrolls, and the page no longer bounces or pulls past its edges. Text can't be selected by accident, except in form fields.
- **Settings rows** keep their text full width, and wide controls (such as "Miko's look") move to their own line.
- **Faster scanning:** the scanner model starts loading when you open the Scan tab. The photo is cropped to 224 px before recognition, and it's read with an object URL instead of base64. The scanner's libraries and model are cached after the first download.
- **Hosting:** the free Netlify Drop plan adds a "Powered by Netlify" badge that covers the bottom of the screen. Host on Cloudflare Pages or GitHub Pages instead, which add no badge.
- Service worker cache is `myfit-ai-v13`.

## v14 changes

- **Basket: grams and pieces together.** Each food in a meal keeps its grams. You can type the grams, or use plus and minus, which add or remove one portion. The piece count follows the grams, and the calories and nutrients are worked out from the grams.
- Service worker cache is `myfit-ai-v14`.

## v15 changes

- **Photo identification uses the Gemini proxy** (see `tools/food-proxy/README.md`). The on-device model can't identify most foods, including bread, and often can't load on phones. Until the proxy is set, the scanner says identification isn't available and you can search or pick the food.
- The photo message no longer blames the internet.
- Service worker cache is `myfit-ai-v15`.

## v16 changes

- **Activity (calories burned).** Log a workout or activity from the Activity card on Home. Pick a preset (walk, run, cycle, workout, swim, yoga) or enter the calories yourself. Burned calories add to today's allowance, so "calories left" grows by the same amount. Entries can be removed, and they are kept per day.
- **Livelier home screen.** Today's summary is now a gradient card with a progress ring, a burned-calories pill and tinted macro tiles. Cards are rounder and softer, and the page has a warm glow at the top. Colours follow the light and dark themes.
- Burned calories don't change the automatic target adjustment, which still uses eaten calories only.
- New strings are in `js/i18n_v16.js`. Sinhala and Tamil drafts need review by a native speaker.
- Service worker cache is `myfit-ai-v16`.

## v17 changes

- **Full visual redesign.** Warm glow background, bolder headings, and rounder cards with soft shadows.
- Floating tab bar: a pill above the content, with a gradient on the active tab.
- Gradient primary buttons, soft fields, and bottom-sheet style dialogs.
- Each meal has its own colour (breakfast yellow, lunch green, dinner violet, snack pink). Nutrient tiles are tinted to match.
- The home hero tiles are translucent white for readable labels in both themes.
- Colours come from tokens, so light and dark themes both follow the redesign.
- Service worker cache is `myfit-ai-v17`.

## v18 changes

- **Miko is now the Blender red panda** (`models/miko.glb`, exported from Blender). The cat is kept as `models/miko_cat_backup.glb`.
- **Name mapping:** `RIG_ALIAS` in `js/pet.js` maps the code's part names to the names in the Blender file. The studio floor in the file is removed on load.
- **Optional parts:** iris, pupil and tongue are optional, since the Blender file has none of them.
- **Sleep clip:** the file's `MIKO_SLEEP` animation is not played yet. Miko's naps are still code-driven.
- Load failures now log the reason to the browser console ("Miko model not used: ...").
- Service worker cache is `myfit-ai-v18`.

## v19 changes

- **Activity time you can change.** Every activity has a minutes stepper (5 min steps, 5 to 600). Calories are worked out from the activity's intensity (MET), your latest weigh-in (or profile weight, or 70 kg) and the minutes. You can type calories from a watch instead.
- **"Activity" tile** for your own activity: set the time and intensity (light, moderate, vigorous).
- **Daily total resets at midnight.** Activities are saved by date, so today's total starts at zero each day. Yesterday's stay in history.
- **Meal amounts step by the food type.** Weighed foods (rice, curries) go up and down by 5 g. Countable foods (eggs, roti, vadai, samosa...) go up by one piece.
- **Rice is 100 g per cup** (white and red). Calories per cup are now 130 (white) and 111 (red).
- Service worker cache is `myfit-ai-v19`.

## v21 changes

- Phone scrolling fixed: the content column now has a limited height, so only the page content scrolls under the fixed header and tab bar.
- Miko stands on the top edge of a card (no sideways hang pose). The camera is zoomed out so his whole body stays in view, and he is kept between the app bar and the tab bar.
- Service worker cache is `myfit-ai-v21`.

## v22 changes

- The header stays at the top on phones. The layout uses the visible screen height, and the page can't be pushed up.
- The grey mouse toy and its chase are removed. The cotton ball stays.
- Miko's arms are angled outward so they show against the body.
- The chat voice picks a natural voice when the device has one (Samantha on iPhone and Mac, or Google and Microsoft natural voices elsewhere), and speaks a little slower and softer. Voices depend on the device.
- Service worker cache is `myfit-ai-v22`.
