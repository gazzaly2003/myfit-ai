/* Miko: a fluffy red-panda companion built in code with Three.js (no model file needed).
   Fur is made with "shell" layers: each part is drawn several times, pushed outward along its
   normals, with a hair-strand alpha map, which gives a soft furry edge. */
const MikoPet = (() => {
  const SHELLS = 6;
  const FUR_LEN = 0.1;      // fur length in unit space (scaled by each part's size)
  const HOME = { x: -0.45, y: -0.05, z: 0 };
  const HANG = { x: 0.95, y: -0.13, z: 0.3 };
  const TRICKS = ["wave", "jump", "roll", "spin", "hang", "wink", "cheer"];
  const DURATIONS = { wave: 2.6, jump: 1.0, roll: 1.3, spin: 1.2, hang: 5.0, no: 2.0, happy: 1.8, cheer: 1.7, wink: 1.3, dance: 2.6,
    sniff: 2.4, bat: 1.4, pounce: 0.95, groom: 3.0, stretch: 1.9 };

  let ready = false, popT = 0;
  let renderer, scene, camera, clock;
  let eyesL = [], eyesR = [], mouthParts = [];
  let source = "none";
  let root, body2, headG, tailG, earGs = [], leftArm, rightArm, leftLeg, rightLeg, eyeL, eyeR, mouthG, shadow, calorieBox;
  let furTex, SPH, CYL, CIRC;
  const sparkles = [];
  const emojiTex = {};
  let bubbleEl, canvasEl;
  let state = "idle", stateT = 0, stateDur = 0, nextBlinkAt = 2, blinking = 0, scheduleTimer = null;
  const target = { ...HOME };

  /* ---------- movement on screen ----------
     Miko's 3D canvas lives in #petWrap. We move that wrapper with a CSS transform, so he can walk
     across the screen, be dragged, and perch on cards and buttons marked with data-perch. */
  const HANG_OFFSET = 22;     // px: hands sit on the top edge of the thing he hangs from
  const STAND_OFFSET = 14;    // px: feet sit on the top edge of the thing he stands on
  const WALK_SPEED = 120;     // px per second
  let walkSpeed = WALK_SPEED; // faster while chasing the mouse
  let wrapEl = null;
  let pos = { x: 0, y: 0 };
  let walkTarget = null;      // { x, y } on the floor
  let walking = false;
  let facing = 1;             // 1 looks right, -1 looks left
  let perchEl = null, perchMode = "stand";
  let dragging = null;        // { dx, dy } offset while dragged
  let justDragged = false;
  let lastAct = 0, nextWander = 0, peekReturn = null, peekTimer = 0;
  let sleeping = false, sleepPuff = 0;
  let look = "classic";
  let morphMeshes = [];        // meshes with the Chubby body shape
  let shapeTarget = 0.5, shapeNow = 0.5;

  /* ---------- materials & fur ---------- */
  function mat(color, extra) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...extra });
  }

  function makeFurTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#000";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      const len = 7 + Math.random() * 12, ang = (Math.random() - 0.5) * 0.9;
      const v = 150 + Math.random() * 105;
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 1 + Math.random() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len + len * 0.6);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    return t;
  }

  // One fur shell: the same geometry pushed out along its normals by k
  function furShellMat(color, k) {
    const m = new THREE.MeshStandardMaterial({
      color, roughness: 0.9, transparent: true, alphaMap: furTex, depthWrite: false
    });
    m.onBeforeCompile = sh => {
      sh.uniforms.shellK = { value: k };
      sh.vertexShader = "uniform float shellK;\n" + sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed += normalize(objectNormal) * shellK;"
      );
    };
    return m;
  }

  // A furry part: solid base + shells. Position, scale and rotation are applied to the group.
  function fur({ parent, geo = SPH, color, base = 0.82, s = [1, 1, 1], p = [0, 0, 0], r = [0, 0, 0], len = FUR_LEN }) {
    const g = new THREE.Group();
    g.scale.set(...s);
    g.position.set(...p);
    g.rotation.set(...r);
    const baseCol = new THREE.Color(color).multiplyScalar(base);
    g.add(new THREE.Mesh(geo, mat(baseCol)));
    for (let k = 1; k <= SHELLS; k++) g.add(new THREE.Mesh(geo, furShellMat(color, (k / SHELLS) * len)));
    parent.add(g);
    return g;
  }

  // A smooth (non-fur) part: eyes, nose, paw pads, tongue
  function solid({ parent, geo = SPH, color, s = [1, 1, 1], p = [0, 0, 0], extra }) {
    const m = new THREE.Mesh(geo, mat(color, extra));
    m.scale.set(...s);
    m.position.set(...p);
    parent.add(m);
    return m;
  }

  function texCanvas(size, draw) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), size);
    return new THREE.CanvasTexture(c);
  }

  function emojiTexture(ch) {
    if (!emojiTex[ch]) {
      emojiTex[ch] = texCanvas(96, g => {
        g.font = "70px sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(ch, 48, 52);
      });
    }
    return emojiTex[ch];
  }

  /* ---------- rig ---------- */
  function buildPet() {
    const RUST = 0xd8682c, RUST_DARK = 0x8c3b1d, CREAM = 0xf6e3cc, WHITE = 0xfbf5ef,
          BROWN = 0x3a2016, DARK = 0x1c120e, MOUTH = 0x5a201c, PINK = 0xf27f8a;

    body2 = new THREE.Group();
    root.add(body2);

    // Body and white chest
    fur({ parent: body2, color: RUST, s: [0.55, 0.6, 0.5], p: [0, -0.28, 0] });
    fur({ parent: body2, color: WHITE, s: [0.33, 0.42, 0.24], p: [0, -0.26, 0.34], base: 0.97 });

    // Head
    headG = new THREE.Group();
    headG.position.set(0, 0.52, 0.04);
    body2.add(headG);
    fur({ parent: headG, color: RUST, s: [0.52, 0.46, 0.47] });
    // White cheek ruffs and muzzle
    fur({ parent: headG, color: WHITE, s: [0.2, 0.22, 0.2], p: [-0.3, -0.14, 0.18] });
    fur({ parent: headG, color: WHITE, s: [0.2, 0.22, 0.2], p: [0.3, -0.14, 0.18] });
    fur({ parent: headG, color: WHITE, s: [0.27, 0.2, 0.22], p: [0, -0.2, 0.36] });
    fur({ parent: headG, color: WHITE, s: [0.36, 0.14, 0.2], p: [0, 0.18, 0.2] }); // forehead blaze

    // Ears: white outer with dark brown inside
    earGs = [];
    [-1, 1].forEach(sd => {
      const eg = new THREE.Group();
      eg.position.set(0.37 * sd, 0.4, 0);
      eg.rotation.z = -0.4 * sd;
      headG.add(eg);
      fur({ parent: eg, color: WHITE, s: [0.2, 0.2, 0.11] });
      solid({ parent: eg, color: BROWN, s: [0.12, 0.12, 0.06], p: [0, -0.01, 0.07] });
      earGs.push({ g: eg, side: sd });
    });

    // Big glossy eyes
    const irisTex = texCanvas(128, (g, n) => {
      const grd = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2);
      grd.addColorStop(0, "#1a0d07");
      grd.addColorStop(0.45, "#5c2e14");
      grd.addColorStop(0.8, "#8a4a20");
      grd.addColorStop(1, "#2a140a");
      g.fillStyle = grd;
      g.beginPath(); g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2); g.fill();
    });
    eyeL = makeEye(-1, irisTex, WHITE, DARK);
    eyeR = makeEye(1, irisTex, WHITE, DARK);
    headG.add(eyeL, eyeR);

    // Nose
    solid({ parent: headG, color: DARK, s: [0.085, 0.06, 0.06], p: [0, -0.08, 0.5] });

    // Open, happy mouth with a pink tongue
    mouthG = new THREE.Group();
    mouthG.position.set(0, -0.2, 0.46);
    headG.add(mouthG);
    solid({ parent: mouthG, color: MOUTH, s: [0.16, 0.1, 0.06] });
    solid({ parent: mouthG, color: PINK, s: [0.1, 0.05, 0.05], p: [0, -0.04, 0.02] });

    // Blush
    solid({ parent: headG, color: 0xff8f8f, s: [0.08, 0.05, 0.03], p: [-0.3, -0.06, 0.45], extra: { transparent: true, opacity: 0.55 } });
    solid({ parent: headG, color: 0xff8f8f, s: [0.08, 0.05, 0.03], p: [0.3, -0.06, 0.45], extra: { transparent: true, opacity: 0.55 } });

    // Arms: pivot at shoulder, furry limb, cream paw with a dark pad
    function makeArm(x) {
      const pivot = new THREE.Group();
      pivot.position.set(x, -0.05, 0.1);
      body2.add(pivot);
      fur({ parent: pivot, geo: CYL, color: RUST, s: [0.1, 0.24, 0.1], p: [0, -0.24, 0] });
      fur({ parent: pivot, color: CREAM, s: [0.14, 0.14, 0.13], p: [0, -0.5, 0.04], base: 0.95 });
      solid({ parent: pivot, color: DARK, s: [0.05, 0.03, 0.03], p: [0, -0.52, 0.15] });
      return pivot;
    }
    leftArm = makeArm(-0.5);
    rightArm = makeArm(0.5);

    // Legs: dark brown lower legs and feet, like the reference
    function makeLeg(x) {
      const pivot = new THREE.Group();
      pivot.position.set(x, -0.8, 0);
      body2.add(pivot);
      fur({ parent: pivot, color: RUST_DARK, s: [0.2, 0.26, 0.2], p: [0, -0.16, 0.04] });
      fur({ parent: pivot, color: BROWN, s: [0.17, 0.11, 0.21], p: [0, -0.36, 0.1], base: 0.9 });
      return pivot;
    }
    leftLeg = makeLeg(-0.25);
    rightLeg = makeLeg(0.25);

    // Bushy striped tail
    tailG = new THREE.Group();
    tailG.position.set(0, -0.45, -0.42);
    body2.add(tailG);
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      fur({
        parent: tailG,
        color: i % 2 ? CREAM : RUST_DARK,
        s: [0.27 - 0.02 * i, 0.27 - 0.02 * i, 0.27 - 0.02 * i],
        p: [0.5 * t, 0.8 * t, -0.42 * t],
        len: 0.09
      });
    }

    eyesL = [eyeL]; eyesR = [eyeR]; mouthParts = [mouthG];
  }

  function buildShadow() {
    shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 32),
      new THREE.MeshBasicMaterial({ color: 0x123c39, transparent: true, opacity: 0.2, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, -1.05, 0);
    scene.add(shadow);
  }

  /* ---------- Blender model (models/miko.glb) ---------- */
  // The part names this code uses -> the names in the exported Blender file.
  // Names are as GLTFLoader reads them: spaces become "_" and dots are dropped.
  // The first name found in the file is used, so files that already use the code's names still work.
  const RIG_ALIAS = {
    miko_root: ["MIKO_RIG"],
    pivot_head: ["head"],
    pivot_tail: ["tail_01"],
    pivot_ear_l: ["MIKO_Ear"],
    pivot_ear_r: ["MIKO_Ear001"],
    pivot_arm_l: ["front_armL"],
    pivot_arm_r: ["front_armR"],
    pivot_leg_l: ["rear_legL"],
    pivot_leg_r: ["rear_legR"],
    eye_l: ["MIKO_Eye"],
    shine_l: ["MIKO_Eye_Shine"],
    eye_r: ["MIKO_Eye001"],
    shine_r: ["MIKO_Eye_Shine001"],
    mouth: ["MIKO_Mouth"]
  };

  function bindGLB(gltf) {
    const model = gltf.scene;
    // The Blender file includes a studio floor. Remove it so it doesn't change how Miko is sized.
    const floor = model.getObjectByName("Miko_Studio_Floor");
    if (floor && floor.parent) floor.parent.remove(floor);
    const fit = new THREE.Group();
    fit.add(model);
    root.add(fit);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const s = 2.05 / size.y;                       // fit the model to the same height as before
    fit.scale.setScalar(s);
    fit.position.set(-c.x * s, -box.min.y * s - 1.0, -c.z * s);
    const f = n => {
      for (const k of [n, ...(RIG_ALIAS[n] || [])]) {
        const o = model.getObjectByName(k);
        if (o) return o;
      }
      return undefined;
    };
    body2 = f("miko_root") || model;
    headG = f("pivot_head");
    tailG = f("pivot_tail");
    earGs = [{ g: f("pivot_ear_l"), side: -1 }, { g: f("pivot_ear_r"), side: 1 }];
    leftArm = f("pivot_arm_l");
    rightArm = f("pivot_arm_r");
    leftLeg = f("pivot_leg_l");
    rightLeg = f("pivot_leg_r");
    // Iris, pupil and tongue are optional: the file may not have them.
    eyesL = ["eye_l", "iris_l", "pupil_l", "shine_l"].map(f).filter(Boolean);
    eyesR = ["eye_r", "iris_r", "pupil_r", "shine_r"].map(f).filter(Boolean);
    mouthParts = ["mouth", "tongue"].map(f).filter(Boolean);
    const needed = [headG, tailG, leftArm, rightArm, leftLeg, rightLeg, eyesL[0], eyesR[0], mouthParts[0], ...earGs.map(e => e.g)];
    if (needed.some(x => !x)) throw new Error("rig incomplete");
    source = "blender-glb";
    morphMeshes = [];
    model.traverse(o => {
      const idx = o.isMesh && o.morphTargetDictionary ? o.morphTargetDictionary.Chubby : undefined;
      if (idx !== undefined && o.morphTargetInfluences) morphMeshes.push({ mesh: o, idx });
    });
    applyShape();
  }

  // Fullness of the body: 0 = fit, 1 = fullest. Applied to the Chubby shape key on every frame.
  function applyShape() {
    morphMeshes.forEach(m => { m.mesh.morphTargetInfluences[m.idx] = shapeNow; });
  }

  function loadMiko() {
    return new Promise(resolve => {
      if (typeof THREE.GLTFLoader === "undefined") return resolve(false);
      try {
        new THREE.GLTFLoader().load(
          "models/miko.glb",
          gltf => { try { bindGLB(gltf); resolve(true); } catch (e) { console.warn("Miko model not used:", e && e.message || e); resolve(false); } },
          undefined,
          () => resolve(false)
        );
      } catch (e) { resolve(false); }
    });
  }

  // A big round eye: white eyeball, iris, pupil and two highlights
  function makeEye(side, irisTex, WHITE, DARK) {
    const g = new THREE.Group();
    g.position.set(0.2 * side, 0.04, 0.4);
    solid({ parent: g, color: WHITE, s: [0.16, 0.18, 0.09] });
    const iris = new THREE.Mesh(CIRC, new THREE.MeshStandardMaterial({ map: irisTex, roughness: 0.25 }));
    iris.scale.set(0.12, 0.12, 1);
    iris.position.set(0, -0.005, 0.1);
    g.add(iris);
    solid({ parent: g, color: DARK, s: [0.05, 0.05, 0.02], p: [0, -0.005, 0.11] });
    solid({ parent: g, color: 0xffffff, s: [0.035, 0.035, 0.02], p: [0.045, 0.06, 0.13], extra: { emissive: 0xffffff, emissiveIntensity: 0.8 } });
    solid({ parent: g, color: 0xffffff, s: [0.015, 0.015, 0.01], p: [-0.04, -0.05, 0.13], extra: { emissive: 0xffffff, emissiveIntensity: 0.8 } });
    return g;
  }

  function buildBox() {
    const front = texCanvas(256, (g, n) => {
      const grad = g.createLinearGradient(0, 0, 0, n);
      grad.addColorStop(0, "#ffd166");
      grad.addColorStop(1, "#f38b3b");
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
      g.fillStyle = "#fff";
      g.font = "bold 92px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("kcal", n / 2, 140);
      g.font = "70px sans-serif";
      g.fillText("🔥", n / 2, 60);
    });
    const side = mat(0xf38b3b);
    const frontMat = new THREE.MeshStandardMaterial({ map: front, roughness: 0.6 });
    calorieBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 0.8), [side, side, side, side, frontMat, side]);
    calorieBox.position.set(1.5, -0.3, -0.2);
    calorieBox.visible = false;
    scene.add(calorieBox);
  }

  // Pool of floating hearts, stars and anger marks
  function buildSparkles() {
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture("❤"), transparent: true, opacity: 0, depthWrite: false }));
      s.scale.set(0.3, 0.3, 1);
      s.userData = { life: 0, vx: 0, vy: 0, max: 1 };
      scene.add(s);
      sparkles.push(s);
    }
  }

  function burst(kinds) {
    let idx = 0;
    sparkles.forEach(s => {
      if (s.userData.life > 0) return;
      const kind = kinds[idx++ % kinds.length];
      if (idx > 8) return;
      s.material.map = emojiTexture(kind);
      s.material.needsUpdate = true;
      s.userData.life = s.userData.max = 1.3 + Math.random() * 0.5;
      s.userData.vx = (Math.random() - 0.5) * 0.9;
      s.userData.vy = 0.8 + Math.random() * 0.6;
      s.position.set(root.position.x + (Math.random() - 0.5) * 0.7, root.position.y + 0.8 + Math.random() * 0.4, 0.5);
    });
  }

  /* ---------- lifecycle ---------- */
  function init(canvas, bubble) {
    canvasEl = canvas;
    bubbleEl = bubble;
    if (typeof THREE === "undefined") return false;
    try {
      const w = canvas.clientWidth || 200, h = canvas.clientHeight || 220;
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      renderer.outputEncoding = THREE.sRGBEncoding;
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
      camera.position.set(0.25, 0.5, 6.3);
      camera.lookAt(0.35, 0, 0);
      clock = new THREE.Clock();

      SPH = new THREE.SphereGeometry(1, 24, 16);
      CYL = new THREE.CylinderGeometry(1, 1, 1, 24, 1);
      CIRC = new THREE.CircleGeometry(1, 32);
      furTex = makeFurTexture();

      // Soft studio light with a warm rim so the fur edges glow
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa89b, 1.0));
      const key = new THREE.DirectionalLight(0xffffff, 1.0);
      key.position.set(2.5, 3.5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xffe2c4, 0.6);
      rim.position.set(-3, 2, -3);
      scene.add(rim);

      root = new THREE.Group();
      scene.add(root);
      buildShadow();
      buildBox();
      buildSparkles();
      root.position.set(HOME.x, HOME.y, HOME.z);
      root.scale.setScalar(0.001);
      setupWrap(canvas);
      loadMiko().then(ok => {
        if (!ok) { buildPet(); source = "procedural"; }
        applyLook();
        ready = true;
        requestAnimationFrame(loop);
        scheduleNext();
      });
      return true;
    } catch (e) {
      ready = false;
      return false;
    }
  }

  function say(text, ms = 3600) {
    if (!bubbleEl) return;
    talkId++;
    clearTimeout(talkTimer);
    bubbleEl.textContent = text;
    bubbleEl.classList.add("show");
    clearTimeout(say._t);
    say._t = setTimeout(() => bubbleEl.classList.remove("show"), ms);
  }

  /* ---------- talking with actions ---------- */
  // Words that make Miko act while he talks. Matched on whole words, ignoring case and punctuation.
  const WORD_ACTIONS = [
    { words: ["hello", "hi", "hey", "wave", "bye", "ayubowan", "hai"], act: "wave" },
    { words: ["great", "good", "well", "yay", "amazing", "awesome", "proud", "congratulations", "wow", "nice", "strong", "done", "healthy", "smile", "happy", "glad"], act: "cheer" },
    { words: ["exercise", "walk", "walking", "run", "running", "workout", "gym", "train", "training", "active", "move", "steps"], act: "spin" },
    { words: ["jump", "yes", "lets", "go", "keep", "try", "start", "next", "tomorrow"], act: "jump" },
    { words: ["no", "not", "avoid", "lighter", "too", "high", "careful"], act: "no" },
    { words: ["dance", "music", "party", "celebrate"], act: "dance" },
    { words: ["thanks", "thank", "love", "kiss", "welcome"], act: "wink" },
    { words: ["water", "drink", "fun", "roll"], act: "roll" },
    { words: ["calories", "calorie", "kcal", "box"], act: "hang" }
  ];
  let talkTimer = null, talkId = 0, lastWordAct = 0;

  function actionFor(word) {
    const w = word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const hit = WORD_ACTIONS.find(a => a.words.includes(w));
    return hit ? hit.act : null;
  }

  function doAct(act) {
    if (act === "no") reactNo();
    else if (act === "cheer") reactHappy();
    else play(act, true);
  }

  // Show Miko's reply word by word and act out the words that have an action.
  // With opts.voice, the bubble follows the device voice: call onBoundary(charIndex) as each word is
  // spoken and finish() when the voice ends. If the voice gives no word timing, a timer takes over.
  function talk(text, opts = {}) {
    if (!bubbleEl) return null;
    const id = ++talkId;
    clearTimeout(talkTimer);
    clearTimeout(say._t);
    const toks = [];
    const re = /\S+/g;
    let m;
    const src = String(text || "");
    while ((m = re.exec(src))) toks.push({ w: m[0], at: m.index });
    let shown = 0, sawBoundary = false, fallback = null;
    const per = opts.perWord || 200;
    wake();
    touch();
    bubbleEl.classList.add("show");

    // Reveal words up to n (in order), acting out any word that has an action
    function revealTo(n) {
      if (id !== talkId) return;
      while (shown < n && shown < toks.length) {
        shown++;
        bubbleEl.textContent = toks.slice(0, shown).map(t => t.w).join(" ");
        const act = actionFor(toks[shown - 1].w);
        const now = performance.now();
        if (act && now - lastWordAct > 1100) { lastWordAct = now; doAct(act); }
      }
    }
    function hold() {
      if (id !== talkId) return;
      talkTimer = setTimeout(() => { if (id === talkId) bubbleEl.classList.remove("show"); }, opts.hold || 2600);
    }
    let timedRunning = false;
    function timed() {
      timedRunning = true;
      const step = () => {
        if (id !== talkId) return;
        if (shown >= toks.length) { hold(); return; }
        revealTo(shown + 1);
        talkTimer = setTimeout(step, per);
      };
      step();
    }

    if (opts.voice) {
      // Wait for the voice's word events; if none arrive, show the words on a timer instead
      fallback = setTimeout(() => { if (!sawBoundary && id === talkId) timed(); }, 1200);
      return {
        onBoundary(charIndex) {
          sawBoundary = true;
          clearTimeout(fallback);
          revealTo(toks.filter(t => t.at <= charIndex).length);
        },
        finish() {
          clearTimeout(fallback);
          // No word events came from the voice: keep the timed reveal rather than dumping the text at once
          if (!sawBoundary) { if (!timedRunning) timed(); return; }
          revealTo(toks.length);
          hold();
        }
      };
    }
    timed();
    return null;
  }

  /* ---------- peeping over the chat box while the user types ---------- */
  let peeping = false, peepTimer = null;

  // Pop up over the element while the user types; each keystroke keeps Miko there
  function peepAt(el) {
    if (!el || !inView(el)) return false;
    if (!peeping) { peeping = true; perch(el, "stand"); }
    clearTimeout(peepTimer);
    peepTimer = setTimeout(stopPeep, 1400);
    return true;
  }

  // Stop typing (or clear the box) and Miko drops back down to the floor
  function stopPeep() {
    clearTimeout(peepTimer);
    peepTimer = null;
    if (!peeping) return;
    peeping = false;
    unperch();
  }

  /* ---------- tricks ---------- */
  // Start a trick. Ignored while busy unless force is true (reactions interrupt tricks).
  function play(name, force) {
    if (!ready || !DURATIONS[name] || (state !== "idle" && !force)) return false;
    if (name === "happy" || name === "jump" || name === "cheer") burst(["❤", "⭐", "❤"]);
    if (name === "wink" || name === "wave") burst(["⭐"]);
    state = name;
    stateT = 0;
    stateDur = DURATIONS[name];
    return true;
  }

  function scheduleNext() {
    clearTimeout(scheduleTimer);
    scheduleTimer = setTimeout(() => {
      play(TRICKS[Math.floor(Math.random() * TRICKS.length)]);
      scheduleNext();
    }, 6000 + Math.random() * 5000);
  }

  function reactHappy() { if (!play("happy", true)) play("jump", true); }
  function reactNo() { play("no", true); burst(["💢"]); }
  function reactWave() { play("wave", true); }
  // Tapping Miko cycles through cute reactions
  function tap() {
    wake();
    lastAct = clock.elapsedTime || 0;
    const pick = ["wink", "cheer", "wave", "jump", "dance"][Math.floor(Math.random() * 5)];
    play(pick, true);
  }

  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }
  function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

  /* ---------- per-frame animation ---------- */
  function animate(dt, t) {
    if (t > nextBlinkAt && blinking <= 0) { blinking = 0.14; nextBlinkAt = t + 2.2 + Math.random() * 2.6; }
    if (blinking > 0) blinking -= dt;
    const blink = blinking > 0 ? 0.08 : 1;

    const p = stateDur ? Math.min(1, stateT / stateDur) : 0;
    // Idle defaults (gentle breathing, sway and ear flaps so Miko always looks alive)
    // The Blender model rests with its paws raised, as in the reference picture
    const REST_ARM = source === "blender-glb" ? 0.42 : 0.2;
    let armL = -REST_ARM + Math.sin(t * 1.7) * 0.06, armR = REST_ARM + Math.sin(t * 1.7 + 1) * 0.06;
    let legL = 0, legR = 0, headYaw = 0, headPitch = 0, headRoll = Math.sin(t * 1.3) * 0.06;
    let bodyY = Math.sin(t * 2) * 0.035, bodyRx = 0, bodyRy = 0, jumpY = 0;
    let squash = 1 + Math.sin(t * 2.4) * 0.02;
    let eyeL_ = 1, eyeR_ = 1, mouthX = 1, mouthY = 1;
    let tailWag = Math.sin(t * 3.2) * 0.35, earFlap = Math.sin(t * 5) * 0.08;
    let targetPos = HOME;

    switch (state) {
      case "wave":
        armR = 2.6 + Math.sin(stateT * 16) * 0.5;
        bodyRy = Math.sin(stateT * 6) * 0.12;
        headRoll = Math.sin(stateT * 8) * 0.1;
        eyeL_ = eyeR_ = 0.25; mouthY = 1.4;
        break;
      case "jump":
        jumpY = 1.2 * 4 * p * (1 - p);
        squash = 1 + 0.12 * Math.sin(p * Math.PI * 2);
        armL = 2.5; armR = -2.5; eyeL_ = eyeR_ = 0.5; mouthY = 1.3;
        break;
      case "cheer":
        jumpY = 0.5 * Math.abs(Math.sin(p * Math.PI * 3));
        armL = 2.6 + Math.sin(stateT * 12) * 0.3;
        armR = -2.6 - Math.sin(stateT * 12) * 0.3;
        eyeL_ = eyeR_ = 0.3; mouthY = 1.5;
        break;
      case "happy":
        jumpY = 0.7 * Math.abs(Math.sin(p * Math.PI * 4));
        armL = 2.2; armR = -2.2;
        eyeL_ = eyeR_ = 0.25; mouthY = 1.5;
        break;
      case "roll":
        bodyRx = p * Math.PI * 2;
        jumpY = 0.9 * 4 * p * (1 - p);
        break;
      case "spin":
        bodyRy = p * Math.PI * 2;
        jumpY = 0.5 * 4 * p * (1 - p);
        break;
      case "wink":
        eyeL_ = p > 0.15 && p < 0.85 ? 0.08 : 1;
        headRoll = 0.15 * Math.sin(p * Math.PI);
        armR = 1.4 + Math.sin(stateT * 10) * 0.2;
        mouthY = 1.3;
        break;
      case "hang":
        targetPos = HANG;
        armL = 2.9;
        armR = -2.9 + Math.sin(t * 9) * 0.2; // free hand waves
        legL = 0.25 * Math.sin(t * 4); legR = -0.25 * Math.sin(t * 4 + 1);
        headYaw = 0.25 * Math.sin(t * 2);
        tailWag = Math.sin(t * 5) * 0.4;
        eyeL_ = eyeR_ = 0.8; mouthY = 1.2;
        break;
      case "dance":
        armL = 2.2 + Math.sin(stateT * 9) * 0.5;
        armR = -2.2 - Math.sin(stateT * 9) * 0.5;
        bodyRy = Math.sin(stateT * 4.5) * 0.35;
        jumpY = 0.22 * Math.abs(Math.sin(stateT * 9));
        headRoll = Math.sin(stateT * 4.5) * 0.15;
        eyeL_ = eyeR_ = 0.7; mouthY = 1.4;
        break;
      case "sniff":
        // nose down to the button, nose twitching, tail low
        headPitch = 0.6 + Math.sin(stateT * 14) * 0.05;
        headYaw = 0.2 * Math.sin(stateT * 5);
        mouthY = 0.9 + 0.2 * Math.abs(Math.sin(stateT * 18));
        bodyRx = 0.08;
        tailWag = Math.sin(stateT * 2) * 0.2;
        eyeL_ = eyeR_ = 0.9;
        break;
      case "bat":
        // a quick paw swipe at the ball, eyes following it
        armR = 0.15 + 1.9 * Math.sin(Math.min(1, stateT / 0.4) * Math.PI);
        bodyRy = Math.sin(stateT * 6) * 0.12;
        tailWag = 0.5 + Math.sin(stateT * 10) * 0.3;
        eyeL_ = eyeR_ = 0.7; mouthY = 1.1;
        break;
      case "pounce": {
        // crouch low, then spring forward with both paws out
        if (p < 0.35) {
          bodyY = -0.14 * (p / 0.35);
          legL = 0.4; legR = 0.4;
          eyeL_ = eyeR_ = 1.2;
        } else {
          const u = (p - 0.35) / 0.65;
          jumpY = 0.9 * 4 * u * (1 - u);
          armL = -1.5; armR = 1.5;
          eyeL_ = eyeR_ = 1.2; mouthY = 1.1;
        }
        tailWag = Math.sin(stateT * 20) * 0.6;
        break;
      }
      case "groom":
        // licks a paw and wipes the face with it
        armR = 1.5 + 0.35 * Math.sin(stateT * 11);
        headYaw = 0.35 * Math.sin(stateT * 4);
        headRoll = 0.2 * Math.sin(stateT * 3);
        eyeL_ = eyeR_ = 0.55; mouthY = 1.05;
        break;
      case "stretch": {
        // a long yawn and stretch: back arches, paws reach out, head tips back
        const s = Math.sin(p * Math.PI);
        bodyRx = -0.25 * s;
        headPitch = -0.2 * s;
        armL = -0.9 * s - 0.1; armR = 0.9 * s + 0.1;
        eyeL_ = eyeR_ = 0.3 + 0.7 * (1 - s); mouthY = 1.25 * s + 0.2;
        tailWag = 0.8 * Math.sin(stateT * 3);
        break;
      }
      case "no":
        headYaw = Math.sin(p * Math.PI * 6) * 0.5;
        armL = 1.3; armR = -1.3; // arms crossed
        eyeL_ = eyeR_ = 0.6; mouthX = 1.2; mouthY = 0.45;
        bodyY = Math.sin(t * 6) * 0.02;
        break;
    }

    // Walking: legs swing and the body bobs
    if (walking && state === "idle") {
      legL = 0.45 * Math.sin(t * 10); legR = -legL;
      bodyY = Math.abs(Math.sin(t * 10)) * 0.06;
      tailWag = Math.sin(t * 8) * 0.5;
    }
    // Perched on a card or button: hang from the top edge (hands up) or stand on it
    if (perchEl && state === "idle") {
      headYaw = 0.2 * Math.sin(t * 1.4);
    }
    // Peeping over the chat box while the user types: head tilted, eyes wide
    if (peeping && perchEl && state === "idle") {
      headYaw = 0.3 * Math.sin(t * 2.2);
      headRoll = 0.22 + Math.sin(t * 3) * 0.04;
      eyeL_ = eyeR_ = 1.12;
    }
    // Asleep: eyes closed, slow breathing, Zzz puffs
    if (sleeping && state === "idle") {
      bodyY = Math.sin(t * 1.1) * 0.05;
      headRoll = 0.25;
      eyeL_ = eyeR_ = 0.06;
      mouthY = 0.6;
      tailWag = Math.sin(t * 1.1) * 0.12;
      armL = -0.25; armR = 0.25;
      sleepPuff -= dt;
      if (sleepPuff <= 0) { burst(["💤"]); sleepPuff = 2.4; }
    }

    // Move toward the target (hang moves Miko onto the calorie box edge)
    const k = Math.min(1, dt * 6);
    root.position.x += (targetPos.x - root.position.x) * k;
    root.position.y += (targetPos.y - root.position.y) * k;
    root.position.z += (targetPos.z - root.position.z) * k;

    body2.position.y = bodyY + jumpY;
    body2.rotation.x = bodyRx;
    body2.rotation.y = bodyRy;
    body2.scale.set(1 / squash, squash, 1 / squash);

    headG.rotation.y = headYaw;
    headG.rotation.x = headPitch;
    headG.rotation.z = headRoll;
    tailG.rotation.y = tailWag;
    earGs.forEach(e => { e.g.rotation.z = -0.4 * e.side + earFlap * e.side; });

    leftArm.rotation.z = armL;
    rightArm.rotation.z = armR;
    leftLeg.rotation.x = legL;
    rightLeg.rotation.x = legR;

    eyesL.forEach(o => { o.scale.y = eyeL_ * blink; });
    eyesR.forEach(o => { o.scale.y = eyeR_ * blink; });
    mouthParts.forEach(o => { o.scale.set(mouthX, mouthY, 1); });

    calorieBox.visible = state === "hang";
    // Looking at the eyes: the blink still closes them when asleep, so keep the closed look
    if (sleeping && state === "idle") { eyesL.forEach(o => { o.scale.y = 0.06; }); eyesR.forEach(o => { o.scale.y = 0.06; }); }

    // Shadow follows Miko and shrinks while jumping
    shadow.position.x = root.position.x;
    shadow.scale.setScalar(Math.max(0.5, 1 - jumpY * 0.35));
    shadow.material.opacity = 0.2 * Math.max(0.3, 1 - jumpY * 0.5);

    // Pop-in when the app opens
    if (popT < 1) {
      popT = Math.min(1, popT + dt / 0.8);
      const sc = Math.max(0.001, easeOutBack(popT));
      root.scale.set(sc * facing, sc, sc);
    }

    // Sparkles float up and fade
    sparkles.forEach(s => {
      const u = s.userData;
      if (u.life <= 0) { s.material.opacity = 0; return; }
      u.life -= dt;
      s.position.x += u.vx * dt;
      s.position.y += u.vy * dt;
      const life = Math.max(0, u.life) / u.max;
      s.material.opacity = Math.min(1, life * 1.5);
      s.scale.setScalar(0.22 + (1 - life) * 0.18);
    });

    // The body shape eases toward the plan's current fullness
    shapeNow += (shapeTarget - shapeNow) * Math.min(1, dt * 1.5);
    applyShape();

    // Finish a trick
    if (state !== "idle") {
      stateT += dt;
      if (stateT >= stateDur) { state = "idle"; stateT = 0; stateDur = 0; }
    }
  }


  /* ---------- movement ---------- */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const LOOK_TINT = { classic: [1, 1, 1], golden: [1.25, 1.02, 0.62], sky: [0.72, 0.92, 1.3], moonlight: [0.62, 0.68, 1.05] };
  const KEEP_COLOUR = /eye|iris|pupil|shine|mouth|tongue|nose|pad|blush/;

  function touch() { lastAct = clock ? clock.elapsedTime : 0; }
  function wrapSize() { return { w: (wrapEl && wrapEl.offsetWidth) || 172, h: (wrapEl && wrapEl.offsetHeight) || 204 }; }
  function tabbarHeight() {
    const bar = document.querySelector(".tabbar");
    return bar && getComputedStyle(bar).display !== "none" ? bar.offsetHeight : 0;
  }
  function floorY() { return window.innerHeight - wrapSize().h - tabbarHeight() - 6; }
  function clampPos() {
    const { w, h } = wrapSize();
    pos.x = clamp(pos.x, -w * 0.5, window.innerWidth - w * 0.4);
    // never above the app bar, so Miko does not cover the language picker or the bell
    pos.y = clamp(pos.y, 64, Math.max(64, window.innerHeight - h));
  }
  function inView(el) {
    if (!el || !el.isConnected || el.offsetParent === null) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top > 0 && r.top < window.innerHeight - 120;
  }

  function onArrive() {
    touch();
    if (peekReturn !== null) peekTimer = 2.4;   // peek for a moment, then go back
  }

  function moveStep(dt, t) {
    if (!wrapEl) return;
    walking = false;
    if (dragging) {
      // position follows the pointer (set in the pointer handlers)
    } else if (perchEl) {
      if (inView(perchEl)) {
        const r = perchEl.getBoundingClientRect();
        const { w, h } = wrapSize();
        const tx = clamp(r.left + r.width / 2 - w / 2, 0, window.innerWidth - w);
        const ty0 = r.top - h + STAND_OFFSET;   // always stand on the card's top edge (no sideways hang pose)
        // keep the whole of Miko on screen, below the app bar and above the tab bar
        const ty = clamp(ty0, 64, Math.max(64, window.innerHeight - h));
        const k = Math.min(1, dt * 10);
        pos.x += (tx - pos.x) * k;
        pos.y += (ty - pos.y) * k;
        facing = tx > window.innerWidth / 2 ? -1 : 1;
      } else {
        // the card is gone (tab changed or scrolled away): drop to the floor
        perchEl = null;
        walkTarget = { x: pos.x, y: floorY() };
      }
    } else if (walkTarget) {
      const dx = walkTarget.x - pos.x, dy = walkTarget.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) {
        pos.x = walkTarget.x; pos.y = walkTarget.y;
        walkTarget = null;
        onArrive();
      } else {
        const step = Math.min(dist, walkSpeed * dt);
        pos.x += dx / dist * step;
        pos.y += dy / dist * step;
        walking = true;
        if (Math.abs(dx) > 1) facing = dx > 0 ? 1 : -1;
      }
    } else {
      pos.y += (floorY() - pos.y) * Math.min(1, dt * 8);
      if (peekTimer > 0) {
        peekTimer -= dt;
        if (peekTimer <= 0 && peekReturn !== null) { walkTarget = { x: peekReturn, y: floorY() }; peekReturn = null; }
      } else if (state === "idle" && !sleeping && !hunt) {
        wander(t);
      }
    }
    // Hunts run every frame, whether Miko is walking, perched or standing still
    if (hunt && !dragging && !sleeping) updateHunt(dt, t);
    clampPos();
    wrapEl.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
  }

  // Idle life: now and then Miko hangs off a card, walks somewhere, peeks from the edge, or naps
  function wander(t) {
    if (t < nextWander) return;
    nextWander = t + 14 + Math.random() * 12;
    if (t - lastAct > 150) { sleep(); return; }
    const cands = Array.from(document.querySelectorAll("[data-perch]")).filter(inView);
    const roll = Math.random();
    if (roll < 0.16 && startHunt("ball")) return;
    if (roll < 0.28 && startHunt("mouse")) return;
    if (roll < 0.38 && startHunt("sniff")) return;
    if (cands.length && roll < 0.56) {
      const el = cands[Math.floor(Math.random() * cands.length)];
      perch(el, el.dataset.perch);
    } else if (roll < 0.68) {
      peek();
    } else if (roll < 0.8) {
      const { w } = wrapSize();
      walkTo(8 + Math.random() * (window.innerWidth - w - 16), floorY());
    } else if (roll < 0.9) {
      play("stretch");
    } else {
      play("groom");
    }
  }

  function perch(el, mode) {
    if (!el) return false;
    perchEl = el;
    perchMode = mode === "hang" ? "hang" : "stand";
    walkTarget = null;
    peekReturn = null;
    wake();
    touch();
    return true;
  }
  function unperch() {
    if (perchEl) { perchEl = null; walkTarget = { x: pos.x, y: floorY() }; }
  }
  function walkTo(x, y) {
    perchEl = null;
    const { w } = wrapSize();
    walkTarget = { x: clamp(x, 0, window.innerWidth - w), y: y == null ? floorY() : y };
    wake();
    touch();
  }
  function peek() {
    const { w } = wrapSize();
    peekReturn = pos.x;
    perchEl = null;
    walkTarget = { x: window.innerWidth - w * 0.4, y: floorY() };
    touch();
  }
  function sleep() {
    if (perchEl) return;
    sleeping = true;
    sleepPuff = 0;
  }
  function wake() {
    if (sleeping) { sleeping = false; touch(); }
  }
  function dance() { play("dance", true); }

  /* ---------- play: the cotton ball, the mouse, and sniffing buttons ---------- */
  // Toys sit on the floor line. The ball rolls when batted; the mouse runs away until the cat catches it.
  const toys = {
    ball: { el: null, x: 0, rot: 0, vx: 0 },
    mouse: { el: null, x: 0, vx: 0, caught: false }
  };
  let hunt = null;   // { kind, step, t, total, bats }

  function ensureToys() {
    if (!toys.ball.el) {
      toys.ball.el = document.getElementById("toyBall");
      toys.ball.x = window.innerWidth * 0.68;
    }
    return !!toys.ball.el;   // the mouse toy has been removed; the cotton ball remains
  }
  function toyY() { return floorY() + wrapSize().h - 40; }
  function drawToys() {
    const b = toys.ball, m = toys.mouse;
    if (!ensureToys()) return;
    b.el.style.transform = `translate(${b.x}px, ${toyY()}px) rotate(${b.rot}deg)`;
    if (m.el) {   // the mouse toy has been removed from the page
      m.el.style.transform = `translate(${m.x}px, ${toyY()}px) scaleX(${m.vx < 0 ? -1 : 1})`;
      m.el.hidden = m.caught || !!(wrapEl && wrapEl.hidden);
    }
    b.el.hidden = !!(wrapEl && wrapEl.hidden);
  }
  function updateToys(dt) {
    if (!ensureToys()) return;
    const b = toys.ball, m = toys.mouse;
    // the ball rolls and slows down with friction
    if (Math.abs(b.vx) > 1) {
      b.x += b.vx * dt;
      b.rot += b.vx * dt * 0.9;
      b.vx *= Math.pow(0.15, dt);
    }
    b.x = clamp(b.x, 0, window.innerWidth - 34);
    // the mouse scurries and bounces off the edges of the screen
    if (m.vx && !m.caught) {
      m.x += m.vx * dt;
      if (m.x < 4 || m.x > window.innerWidth - 38) { m.vx = -m.vx; m.x = clamp(m.x, 4, window.innerWidth - 38); }
    }
    drawToys();
  }

  // Things worth sniffing: the buttons and cards on the screen the user is looking at
  function sniffTargets() {
    return Array.from(document.querySelectorAll("button.btn, button.chip, [data-perch]"))
      .filter(el => inView(el) && !el.closest("#petWrap") && !el.closest("dialog"));
  }

  function startHunt(kind) {
    if (kind === "mouse") return false;   // mouse chase removed
    if (hunt || !ready || state !== "idle" || sleeping || dragging || peeping || perchEl) return false;
    if (!ensureToys() && kind !== "sniff") return false;
    if (kind === "sniff" && !sniffTargets().length) return false;
    hunt = { kind, step: 0, t: 0, total: 0, bats: 0 };
    wake();
    touch();
    return true;
  }

  function endHunt() {
    hunt = null;
    walkSpeed = WALK_SPEED;
    if (perchEl && !peeping) unperch();
    touch();
  }

  function updateHunt(dt) {
    const h = hunt;
    h.t += dt;
    h.total += dt;
    if (h.total > 30) { endHunt(); return; }    // never get stuck

    if (h.kind === "ball") {
      const b = toys.ball;
      if (h.step === 0) {                        // walk up to the ball
        walkTo(b.x - 26, floorY());
        h.step = 1; h.t = 0;
      } else if (h.step === 1 && !walkTarget && state === "idle") {
        // bat it away from the cat
        const dir = b.x >= pos.x ? 1 : -1;
        play("bat");
        b.vx = 260 * dir;
        h.bats++;
        h.step = 2; h.t = 0;
      } else if (h.step === 2 && h.t > 1.6 && state === "idle") {
        if (h.bats < 2) { h.step = 0; } else { endHunt(); }
      }
    } else if (h.kind === "mouse") {
      const m = toys.mouse;
      if (h.step === 0) {                        // the mouse runs away from the cat
        m.vx = (m.x >= pos.x ? 1 : -1) * 150;
        walkSpeed = 215;                         // the cat is quicker than the mouse
        h.step = 1; h.t = 0;
      } else if (h.step === 1) {                 // chase it
        if (h.t > 3.5) m.vx *= Math.pow(0.2, dt); // the mouse tires and slows down
        walkTarget = { x: clamp(m.x - 14, 0, window.innerWidth - 40), y: floorY() };
        walking = true;
        if (Math.abs(pos.x - m.x) < 46 && state === "idle") {
          m.vx = 0; m.caught = true;             // pounce!
          play("pounce", true);
          walkTarget = null;
          h.step = 2; h.t = 0;
        } else if (h.t > 9) {
          endHunt();
        }
      } else if (h.step === 2 && state === "idle") {
        // done: the mouse comes back somewhere else
        m.caught = false;
        m.x = 10 + Math.random() * (window.innerWidth - 60);
        walkSpeed = WALK_SPEED;
        endHunt();
      }
    } else if (h.kind === "sniff") {
      if (h.step === 0) {                        // hop up on a button to sniff it
        const cands = sniffTargets();
        if (!cands.length) { endHunt(); return; }
        const el = cands[Math.floor(Math.random() * cands.length)];
        perch(el, "stand");
        h.step = 1; h.t = 0;
      } else if (h.step === 1) {
        if (!perchEl) { endHunt(); return; }
        const r = perchEl.getBoundingClientRect();
        const { w, h: hh } = wrapSize();
        const tx = clamp(r.left + r.width / 2 - w / 2, 0, window.innerWidth - w);
        const ty = r.top - hh + STAND_OFFSET;
        if (Math.abs(pos.x - tx) < 8 && Math.abs(pos.y - ty) < 8 && state === "idle") {
          play("sniff", true);
          h.step = 2; h.t = 0;
        }
      } else if (h.step === 2 && h.t > 0.3 && state === "idle") {
        endHunt();
      }
    }
  }

  function applyLook() {
    if (!root) return;
    const tint = LOOK_TINT[look] || LOOK_TINT.classic;
    root.traverse(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      const m = o.material;
      if (!m.userData.baseColor) m.userData.baseColor = m.color.clone();
      if (KEEP_COLOUR.test(o.name || "") || KEEP_COLOUR.test(m.name || "")) return;
      m.color.copy(m.userData.baseColor).multiply(new THREE.Color(tint[0], tint[1], tint[2]));
    });
  }
  function setLook(id) {
    look = LOOK_TINT[id] ? id : "classic";
    applyLook();
  }

  // Drag Miko anywhere; he drops back down to the floor when let go
  function setupDrag(canvas) {
    canvas.addEventListener("pointerdown", e => {
      if (!wrapEl) return;
      dragging = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", e => {
      if (!dragging) return;
      if (!dragging.moved) {
        if (Math.hypot(e.clientX - dragging.sx, e.clientY - dragging.sy) < 6) return;
        dragging.moved = true;
        perchEl = null;
        walkTarget = null;
        wake();
      }
      pos.x = e.clientX - dragging.dx;
      pos.y = e.clientY - dragging.dy;
    });
    const end = () => {
      if (!dragging) return;
      const moved = dragging.moved;
      dragging = null;
      if (moved) {
        justDragged = true;
        setTimeout(() => { justDragged = false; }, 0);
        walkTarget = { x: pos.x, y: floorY() };   // fall back to the floor
        touch();
        play("jump", true);
        say("Wheee!", 1500);
      }
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    // After a drag, the click that follows is not a tap
    canvas.addEventListener("click", e => { if (justDragged) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  function setupWrap(canvas) {
    wrapEl = canvas.parentElement;
    if (!wrapEl) return;
    wrapEl.style.left = "0";
    wrapEl.style.top = "0";
    wrapEl.style.right = "auto";
    wrapEl.style.bottom = "auto";
    pos = { x: window.innerWidth - wrapSize().w - 12, y: floorY() };
    setupDrag(canvas);
  }

  function loop() {
    if (!ready) return;
    // Movement follows real time (walking speed holds even on a slow device); animation steps stay small
    const raw = clock.getDelta();
    moveStep(Math.min(0.2, raw), clock.elapsedTime);
    updateToys(Math.min(0.2, raw));
    animate(Math.min(0.05, raw), clock.elapsedTime);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  return {
    init, play, say, reactHappy, reactNo, reactWave, tap,
    perch, unperch, walkTo, peek, dance, sleep, wake, setLook, talk, peepAt, stopPeep, startHunt,
    get ready() { return ready; },
    get source() { return source; },
    get state() { return state; },
    get perched() { return perchEl ? (perchEl.dataset.perch || perchMode) : null; },
    get sleeping() { return sleeping; },
    get look() { return look; },
    get bodyShape() { return shapeNow; },
    setBodyShape(v) { shapeTarget = Math.max(0, Math.min(1, Number(v) || 0)); },
    get hunting() { return hunt ? hunt.kind : null; }
  };
})();

if (typeof module !== "undefined") module.exports = { MikoPet };
