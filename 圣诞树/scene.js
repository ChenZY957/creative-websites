(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  if (!canvas) return;

  let ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  const body = document.body;
  const TAU = Math.PI * 2;
  const params = new URLSearchParams(window.location.search);
  const jumpSeconds = Math.min(120, Math.max(0, Number(params.get('t')) || 0));
  const stillMode = params.get('still') === '1';
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = motionQuery.matches;

  if (stillMode) document.documentElement.classList.add('still');

  const PALETTES = {
    silver: [235, 249, 250],
    ice: [158, 228, 238],
    rose: [255, 180, 204],
    pink: [255, 144, 181],
    gold: [255, 217, 153],
    mint: [176, 242, 216],
    ruby: [244, 112, 127],
    emerald: [108, 219, 176]
  };

  const TIMING = {
    lift: 3150,
    tree: 3350,
    treeEnd: 6750,
    final: 7200
  };

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    layout: null,
    sky: null,
    stars: [],
    snow: [],
    motes: [],
    glints: [],
    pines: [],
    tree: null,
    fir: null,
    studio: null,
    figures: null,
    firVisible: false,
    foreground: null,
    bodyLayer: null,
    mountainsLayer: null,
    giftLayer: null,
    sparks: [],
    meteors: [],
    pointer: { x: 0, y: 0, tx: 0, ty: 0 },
    lastFrame: 0,
    startTime: 0,
    elapsed: 0,
    growth: 0,
    starBurst: false,
    nextMeteor: 11 + Math.random() * 8,
    lastClassTree: false,
    lastClassFinal: false,
    reduced: reduceMotion,
    resizeRaf: 0
  };

  const sprites = {
    glow: {},
    flare: {},
    bauble: {},
    bough: {},
    aurora: [],
    cameo: []
  };

  const timelineStart = performance.now();
  state.startTime = timelineStart - jumpSeconds * 1000;
  state.starBurst = jumpSeconds > 6.2 || reduceMotion;

  /* -------------------------------------------------------------------------
     Small utilities
     ------------------------------------------------------------------------- */

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;

  function smoothstep(edge0, edge1, value) {
    const t = clamp((value - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function mulberry32(seed) {
    let value = seed >>> 0;
    return function random() {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(width, height = width) {
    const node = document.createElement('canvas');
    node.width = width;
    node.height = height;
    return node;
  }

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
  }

  /* -------------------------------------------------------------------------
     Pre-rendered luminous sprites
     ------------------------------------------------------------------------- */

  function makeGlowSprite(rgb) {
    const size = 96;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.07, 'rgba(255,255,255,0.97)');
    gradient.addColorStop(0.16, rgba(rgb, 0.68));
    gradient.addColorStop(0.36, rgba(rgb, 0.19));
    gradient.addColorStop(0.67, rgba(rgb, 0.045));
    gradient.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return node;
  }

  function makeFlareSprite(rgb) {
    const size = 96;
    const center = size / 2;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    g.globalCompositeOperation = 'lighter';

    const core = g.createRadialGradient(center, center, 0, center, center, center);
    core.addColorStop(0, 'rgba(255,255,255,0.98)');
    core.addColorStop(0.08, rgba(rgb, 0.55));
    core.addColorStop(0.3, rgba(rgb, 0.09));
    core.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = core;
    g.fillRect(0, 0, size, size);

    for (let i = 0; i < 2; i += 1) {
      g.save();
      g.translate(center, center);
      g.rotate(i * Math.PI / 2);
      const ray = g.createLinearGradient(-center, 0, center, 0);
      ray.addColorStop(0, rgba(rgb, 0));
      ray.addColorStop(0.22, rgba(rgb, 0.04));
      ray.addColorStop(0.47, rgba(rgb, 0.55));
      ray.addColorStop(0.5, 'rgba(255,255,255,0.94)');
      ray.addColorStop(0.53, rgba(rgb, 0.55));
      ray.addColorStop(0.78, rgba(rgb, 0.04));
      ray.addColorStop(1, rgba(rgb, 0));
      g.fillStyle = ray;
      g.fillRect(-center, -1.35, size, 2.7);
      g.restore();
    }

    return node;
  }

  function makeBaubleSprite(rgb) {
    const size = 96;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const cx = size / 2;
    const cy = size / 2 + 2;
    const radius = size * 0.34;

    g.save();
    g.beginPath();
    g.arc(cx, cy, radius, 0, TAU);
    g.clip();

    const sphere = g.createRadialGradient(
      cx - radius * 0.42,
      cy - radius * 0.45,
      radius * 0.05,
      cx,
      cy,
      radius * 1.08
    );
    sphere.addColorStop(0, 'rgba(255,255,252,0.99)');
    sphere.addColorStop(0.1, rgba(rgb, 0.98));
    sphere.addColorStop(0.48, rgba(rgb, 0.92));
    sphere.addColorStop(0.82, 'rgba(71,44,51,0.9)');
    sphere.addColorStop(1, 'rgba(20,17,20,0.9)');
    g.fillStyle = sphere;
    g.fillRect(0, 0, size, size);

    const shade = g.createLinearGradient(cx - radius, cy, cx + radius, cy);
    shade.addColorStop(0, 'rgba(255,255,255,0.36)');
    shade.addColorStop(0.26, 'rgba(255,255,255,0.06)');
    shade.addColorStop(0.58, 'rgba(25,14,20,0.08)');
    shade.addColorStop(1, 'rgba(10,8,11,0.5)');
    g.fillStyle = shade;
    g.fillRect(0, 0, size, size);

    const warmGlint = g.createRadialGradient(
      cx - radius * 0.34,
      cy - radius * 0.4,
      0,
      cx - radius * 0.34,
      cy - radius * 0.4,
      radius * 0.38
    );
    warmGlint.addColorStop(0, 'rgba(255,255,255,0.95)');
    warmGlint.addColorStop(0.3, 'rgba(255,248,226,0.52)');
    warmGlint.addColorStop(1, 'rgba(255,248,226,0)');
    g.fillStyle = warmGlint;
    g.fillRect(0, 0, size, size);
    g.restore();

    g.strokeStyle = rgba(rgb, 0.7);
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(cx, cy, radius, 0, TAU);
    g.stroke();

    const cap = g.createLinearGradient(cx - 5, cy - radius - 7, cx + 5, cy - radius + 1);
    cap.addColorStop(0, 'rgba(255,238,195,0.9)');
    cap.addColorStop(0.45, 'rgba(193,147,86,0.88)');
    cap.addColorStop(1, 'rgba(84,54,31,0.9)');
    g.fillStyle = cap;
    g.fillRect(cx - 5, cy - radius - 7, 10, 8);
    g.strokeStyle = 'rgba(28,21,16,0.7)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy - radius - 1, 6.5, Math.PI, TAU);
    g.stroke();

    const rimLight = g.createRadialGradient(
      cx - radius * 0.32,
      cy - radius * 0.44,
      0,
      cx - radius * 0.32,
      cy - radius * 0.44,
      radius * 0.9
    );
    rimLight.addColorStop(0, 'rgba(255,255,255,0)');
    rimLight.addColorStop(0.72, 'rgba(255,255,255,0)');
    rimLight.addColorStop(0.94, rgba(rgb, 0.28));
    rimLight.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rimLight;
    g.beginPath();
    g.arc(cx, cy, radius, 0, TAU);
    g.fill();

    return node;
  }

  function makeBoughSprite(seed, warm) {
    const width = 600;
    const height = 300;
    const node = makeCanvas(width, height);
    const g = node.getContext('2d');
    const random = mulberry32(seed);
    const baseX = 16;
    const tipX = width - 15;
    const stemY = height * 0.56;

    const deep = warm ? [9, 27, 20] : [7, 25, 21];
    const mid = warm ? [30, 68, 48] : [23, 65, 46];
    const sage = warm ? [92, 134, 105] : [80, 128, 100];
    const frost = warm ? [216, 198, 184] : [190, 224, 208];
    const glint = warm ? [255, 220, 207] : [216, 248, 237];

    const stemAt = (u) => ({
      x: baseX + (tipX - baseX) * u,
      y: stemY + Math.sin(u * 2.4 + 0.3) * 2.5 + u * u * 11
    });

    // A soft, transparent hull gives each bough weight without hiding its needle texture.
    g.beginPath();
    g.moveTo(baseX - 2, stemY + 3);
    g.quadraticCurveTo(width * 0.47, stemY - 34, tipX, stemY - 73);
    g.quadraticCurveTo(width * 0.72, stemY + 82, baseX + 10, stemY + 8);
    g.closePath();
    const hull = g.createLinearGradient(baseX, stemY, tipX, stemY + 18);
    hull.addColorStop(0, rgba(deep, 0.3));
    hull.addColorStop(0.55, rgba(mid, 0.25));
    hull.addColorStop(1, rgba(sage, 0.11));
    g.fillStyle = hull;
    g.fill();

    // Main stem.
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(baseX, stemY - 2);
    g.quadraticCurveTo(width * 0.52, stemY - 8, tipX, stemY + 13);
    g.strokeStyle = rgba(deep, 0.8);
    g.lineWidth = 9;
    g.stroke();
    g.strokeStyle = rgba(mid, 0.74);
    g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = rgba(sage, 0.3);
    g.lineWidth = 1.1;
    g.stroke();

    // A few crooked twigs branch from the main stem.
    for (let twig = 0; twig < 16; twig += 1) {
      const u = 0.14 + random() * 0.82;
      const origin = stemAt(u);
      const side = twig % 2 === 0 ? -1 : 1;
      const len = (17 + random() * 62) * (0.5 + u * 0.8);
      const endX = origin.x + len * (0.62 + random() * 0.35);
      const endY = origin.y + side * len * (0.4 + random() * 0.55);
      g.beginPath();
      g.moveTo(origin.x, origin.y);
      g.quadraticCurveTo(
        origin.x + len * 0.52,
        origin.y + side * len * 0.13,
        endX,
        endY
      );
      g.strokeStyle = rgba(mid, 0.27 + random() * 0.18);
      g.lineWidth = 0.9 + random() * 0.8;
      g.stroke();
    }

    // Dense needle strokes, darker underneath and frosted at the tips.
    const needleCount = 430;
    for (let i = 0; i < needleCount; i += 1) {
      const u = 0.015 + Math.pow(random(), 0.66) * 0.975;
      const origin = stemAt(u);
      const side = random() > 0.5 ? -1 : 1;
      const length = (8 + random() * 38) * (0.58 + u * 0.82);
      const angle = side * (0.2 + random() * 0.98) + (random() - 0.5) * 0.32;
      const bend = (random() - 0.5) * 0.55;
      const dx = Math.cos(angle) * length;
      const dy = Math.sin(angle) * length;
      const startX = origin.x + (random() - 0.5) * 8;
      const startY = origin.y + (random() - 0.5) * 7;

      const roll = random();
      let color = deep;
      let alpha = 0.34 + random() * 0.34;
      if (roll > 0.44) {
        color = mid;
        alpha = 0.32 + random() * 0.34;
      }
      if (roll > 0.72) {
        color = sage;
        alpha = 0.27 + random() * 0.3;
      }
      if (roll > 0.87) {
        color = frost;
        alpha = 0.18 + random() * 0.2;
      }

      g.beginPath();
      g.moveTo(startX, startY);
      g.quadraticCurveTo(
        startX + dx * 0.55,
        startY + dy * 0.55 + bend * length * 0.12,
        startX + dx,
        startY + dy
      );
      g.strokeStyle = rgba(color, alpha);
      g.lineWidth = 0.7 + random() * 1;
      g.stroke();
    }

    // Fine highlight needles catch the moon.
    for (let i = 0; i < 112; i += 1) {
      const u = 0.22 + random() * 0.77;
      const origin = stemAt(u);
      const side = random() > 0.5 ? -1 : 1;
      const len = 8 + random() * 23;
      const angle = side * (0.18 + random() * 0.75);
      g.beginPath();
      g.moveTo(origin.x, origin.y);
      g.lineTo(
        origin.x + Math.cos(angle) * len,
        origin.y + Math.sin(angle) * len
      );
      g.strokeStyle = rgba(random() > 0.5 ? glint : sage, 0.2 + random() * 0.25);
      g.lineWidth = 0.65;
      g.stroke();
    }

    // A dusting of snow and two tiny warm lights; the particle layer supplies the rest.
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 13; i += 1) {
      const u = 0.2 + random() * 0.78;
      const p = stemAt(u);
      g.fillStyle = rgba(glint, 0.28 + random() * 0.35);
      g.beginPath();
      g.arc(
        p.x + (random() - 0.5) * (60 + u * 150),
        p.y - random() * 58 - 2,
        0.7 + random() * 1.1,
        0,
        TAU
      );
      g.fill();
    }

    return node;
  }

  function makeNebulaSprite(rgb, seed) {
    const size = 320;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const random = mulberry32(seed);
    g.globalCompositeOperation = 'lighter';

    for (let i = 0; i < 5; i += 1) {
      const x = size * (0.28 + random() * 0.46);
      const y = size * (0.28 + random() * 0.44);
      const radius = size * (0.2 + random() * 0.3);
      const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, rgba(rgb, 0.24 + random() * 0.13));
      gradient.addColorStop(0.38, rgba(rgb, 0.1));
      gradient.addColorStop(1, rgba(rgb, 0));
      g.fillStyle = gradient;
      g.fillRect(0, 0, size, size);
    }

    return node;
  }

  function makeAuroraSprite(seed, colorA, colorB) {
    const width = 1400;
    const height = 700;
    const node = makeCanvas(width, height);
    const g = node.getContext('2d');
    const random = mulberry32(seed);
    const phase = random() * TAU;
    const centerline = (x) => (
      height * 0.5
      + Math.sin((x / width) * TAU * 0.82 + phase) * height * 0.245
      + Math.sin((x / width) * TAU * 2.15 + phase * 1.7) * height * 0.04
    );

    g.globalCompositeOperation = 'lighter';

    // A broad, breathing ribbon underneath the sharper curtains.
    for (let i = 0; i < 145; i += 1) {
      const x = random() * width;
      const y = centerline(x) + (random() - 0.5) * height * 0.055;
      const radius = 50 + random() * 135;
      const glow = g.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, rgba(colorA, 0.032 + random() * 0.052));
      glow.addColorStop(0.42, rgba(colorA, 0.015 + random() * 0.025));
      glow.addColorStop(1, rgba(colorB, 0));
      g.fillStyle = glow;
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    // Soft ribbons give the light a body instead of a single wire.
    const tracePath = () => {
      g.beginPath();
      for (let x = -20; x <= width + 20; x += 10) {
        const y = centerline(clamp(x));
        if (x <= 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    };
    g.save();
    g.filter = 'blur(18px)';
    const softCore = g.createLinearGradient(0, 0, width, 0);
    softCore.addColorStop(0, rgba(colorA, 0));
    softCore.addColorStop(0.18, rgba(colorA, 0.11));
    softCore.addColorStop(0.48, rgba(colorB, 0.17));
    softCore.addColorStop(0.72, rgba(colorA, 0.12));
    softCore.addColorStop(1, rgba(colorA, 0));
    g.strokeStyle = softCore;
    g.lineWidth = 56;
    tracePath();
    g.stroke();
    g.restore();

    // Fine vertical curtains.
    for (let i = 0; i < 560; i += 1) {
      const x = random() * width;
      const edge = Math.pow(Math.sin(Math.PI * clamp(x / width)), 1.3);
      const center = centerline(x) + (random() - 0.5) * 34;
      const length = (24 + Math.pow(random(), 1.7) * 205) * (0.35 + edge * 0.9);
      const top = center - length * (0.12 + random() * 0.4);
      const bottom = center + length * (0.35 + random() * 0.55);
      const drift = (random() - 0.5) * 22;
      const color = random() > 0.8 ? colorB : colorA;
      const curtain = g.createLinearGradient(x, top, x + drift, bottom);
      curtain.addColorStop(0, rgba(color, 0));
      curtain.addColorStop(0.3, rgba(color, (0.018 + random() * 0.08) * edge));
      curtain.addColorStop(0.56, rgba(color, (0.032 + random() * 0.11) * edge));
      curtain.addColorStop(1, rgba(color, 0));
      g.strokeStyle = curtain;
      g.lineWidth = 0.7 + random() * 2.1;
      g.beginPath();
      g.moveTo(x, top);
      g.quadraticCurveTo(x + drift * 0.5, center, x + drift, bottom);
      g.stroke();
    }

    // Frozen dust and tiny stars inside the ribbon.
    for (let i = 0; i < 90; i += 1) {
      const x = random() * width;
      const y = centerline(x) + (random() - 0.5) * 170;
      const radius = 0.4 + random() * 1.9;
      g.fillStyle = rgba(random() > 0.58 ? [244, 255, 239] : colorA, 0.2 + random() * 0.45);
      g.beginPath();
      g.arc(x, y, radius, 0, TAU);
      g.fill();
    }

    // Fade the curtain into the night at both ends.
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createLinearGradient(0, 0, width, 0);
    mask.addColorStop(0, 'rgba(0,0,0,0)');
    mask.addColorStop(0.13, 'rgba(0,0,0,0.92)');
    mask.addColorStop(0.85, 'rgba(0,0,0,0.78)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = mask;
    g.fillRect(0, 0, width, height);

    return node;
  }

  function makeCameoFrame(kind) {
    const size = 192;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const cx = size / 2;
    const cy = size / 2 + 4;
    const radius = size * 0.355;

    // A soft glass halo.
    const halo = g.createRadialGradient(cx, cy, radius * 0.75, cx, cy, radius * 1.45);
    halo.addColorStop(0, 'rgba(247,219,161,0.15)');
    halo.addColorStop(0.55, 'rgba(247,219,161,0.035)');
    halo.addColorStop(1, 'rgba(247,219,161,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, size, size);

    g.save();
    g.beginPath();
    g.arc(cx, cy, radius, 0, TAU);
    g.clip();

    const sky = g.createLinearGradient(0, cy - radius, 0, cy + radius);
    sky.addColorStop(0, '#07152d');
    sky.addColorStop(0.52, '#0d2d3b');
    sky.addColorStop(1, '#3b4e50');
    g.fillStyle = sky;
    g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Miniature aurora, snow and a keepsake motif inside each frame.
    g.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band += 1) {
      const y = cy - radius * 0.5 + band * 10;
      const gradient = g.createLinearGradient(cx - radius, y, cx + radius, y + 20);
      gradient.addColorStop(0, 'rgba(71,190,196,0)');
      gradient.addColorStop(0.4, `rgba(94,230,205,${0.08 + band * 0.025})`);
      gradient.addColorStop(0.7, `rgba(84,181,225,${0.07 + band * 0.02})`);
      gradient.addColorStop(1, 'rgba(80,150,210,0)');
      g.strokeStyle = gradient;
      g.lineWidth = 2 + band;
      g.beginPath();
      g.moveTo(cx - radius, y);
      g.bezierCurveTo(cx - radius * 0.3, y - 18, cx + radius * 0.2, y + 18, cx + radius, y - 2);
      g.stroke();
    }

    g.globalCompositeOperation = 'source-over';
    const ground = g.createLinearGradient(0, cy + radius * 0.24, 0, cy + radius);
    ground.addColorStop(0, 'rgba(143,183,183,0.9)');
    ground.addColorStop(0.5, 'rgba(67,104,110,0.94)');
    ground.addColorStop(1, 'rgba(16,33,39,1)');
    g.fillStyle = ground;
    g.beginPath();
    g.moveTo(cx - radius, cy + radius * 0.46);
    g.quadraticCurveTo(cx - radius * 0.3, cy + radius * 0.26, cx + radius, cy + radius * 0.42);
    g.lineTo(cx + radius, cy + radius);
    g.lineTo(cx - radius, cy + radius);
    g.closePath();
    g.fill();

    if (kind === 0) {
      g.fillStyle = 'rgba(248,231,190,0.94)';
      g.beginPath();
      g.arc(cx + radius * 0.37, cy - radius * 0.37, radius * 0.14, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(8,21,35,0.95)';
      g.beginPath();
      g.arc(cx + radius * 0.43, cy - radius * 0.42, radius * 0.14, 0, TAU);
      g.fill();
      for (let tier = 0; tier < 3; tier += 1) {
        const top = cy + radius * 0.06 + tier * radius * 0.22;
        const spread = radius * (0.18 + tier * 0.09);
        g.fillStyle = tier === 2 ? 'rgba(23,63,53,0.98)' : 'rgba(15,48,41,0.98)';
        g.beginPath();
        g.moveTo(cx - radius * 0.06, top - radius * 0.35);
        g.lineTo(cx - radius * 0.06 - spread, top);
        g.lineTo(cx - radius * 0.06 + spread, top);
        g.closePath();
        g.fill();
      }
      g.fillStyle = 'rgba(7,18,18,0.92)';
      g.fillRect(cx - radius * 0.075, cy + radius * 0.57, radius * 0.03, radius * 0.17);
    } else if (kind === 1) {
      g.fillStyle = 'rgba(242,229,199,0.88)';
      for (let snow = 0; snow < 24; snow += 1) {
        const x = cx - radius + Math.random() * radius * 2;
        const y = cy - radius * 0.35 + Math.random() * radius;
        g.beginPath();
        g.arc(x, y, 0.6 + Math.random() * 1.5, 0, TAU);
        g.fill();
      }
      const giftX = cx + radius * 0.08;
      const giftY = cy + radius * 0.56;
      g.fillStyle = 'rgba(183,45,57,0.96)';
      g.fillRect(giftX - radius * 0.3, giftY - radius * 0.33, radius * 0.6, radius * 0.48);
      g.fillStyle = 'rgba(248,203,115,0.95)';
      g.fillRect(giftX - radius * 0.16, giftY - radius * 0.39, radius * 0.32, radius * 0.54);
      g.fillRect(giftX - radius * 0.32, giftY - radius * 0.1, radius * 0.64, radius * 0.13);
      g.fillStyle = 'rgba(255,235,186,0.9)';
      g.beginPath();
      g.ellipse(giftX - radius * 0.11, giftY - radius * 0.45, radius * 0.1, radius * 0.055, -0.5, 0, TAU);
      g.ellipse(giftX + radius * 0.11, giftY - radius * 0.45, radius * 0.1, radius * 0.055, 0.5, 0, TAU);
      g.fill();
    } else {
      const houseX = cx + radius * 0.06;
      const houseY = cy + radius * 0.47;
      g.fillStyle = 'rgba(37,61,61,0.98)';
      g.fillRect(houseX - radius * 0.3, houseY - radius * 0.22, radius * 0.6, radius * 0.38);
      g.fillStyle = 'rgba(126,83,49,0.95)';
      g.beginPath();
      g.moveTo(houseX - radius * 0.42, houseY - radius * 0.2);
      g.lineTo(houseX, houseY - radius * 0.55);
      g.lineTo(houseX + radius * 0.42, houseY - radius * 0.2);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,215,132,0.95)';
      g.fillRect(houseX - radius * 0.08, houseY - radius * 0.09, radius * 0.16, radius * 0.14);
      g.fillRect(houseX + radius * 0.19, houseY - radius * 0.38, radius * 0.08, radius * 0.2);
      g.fillStyle = 'rgba(238,245,236,0.6)';
      g.beginPath();
      g.moveTo(houseX - radius * 0.43, houseY - radius * 0.195);
      g.lineTo(houseX, houseY - radius * 0.555);
      g.lineTo(houseX + radius * 0.43, houseY - radius * 0.195);
      g.lineTo(houseX + radius * 0.31, houseY - radius * 0.21);
      g.lineTo(houseX, houseY - radius * 0.46);
      g.closePath();
      g.fill();
    }

    // Fine falling snow inside the glass.
    g.fillStyle = 'rgba(240,251,249,0.66)';
    for (let i = 0; i < 24; i += 1) {
      const x = cx - radius + ((i * 73 + 23) % 140) / 140 * radius * 2;
      const y = cy - radius + ((i * 41 + 17) % 120) / 120 * radius * 2;
      g.beginPath();
      g.arc(x, y, 0.65, 0, TAU);
      g.fill();
    }

    const glass = g.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    glass.addColorStop(0, 'rgba(255,255,255,0.18)');
    glass.addColorStop(0.28, 'rgba(255,255,255,0.02)');
    glass.addColorStop(0.65, 'rgba(255,255,255,0)');
    glass.addColorStop(1, 'rgba(255,255,255,0.06)');
    g.fillStyle = glass;
    g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    g.restore();

    // Double gold frame plus a small hanging loop.
    g.strokeStyle = 'rgba(69,47,28,0.9)';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(cx, cy, radius + 3, 0, TAU);
    g.stroke();
    const ring = g.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    ring.addColorStop(0, '#f8e4b4');
    ring.addColorStop(0.28, '#c79b57');
    ring.addColorStop(0.55, '#f3d89e');
    ring.addColorStop(0.82, '#a4763e');
    ring.addColorStop(1, '#efd9a8');
    g.strokeStyle = ring;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, cy, radius + 2, 0, TAU);
    g.stroke();
    g.strokeStyle = 'rgba(255,244,211,0.8)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, radius + 5.5, 0, TAU);
    g.stroke();

    g.strokeStyle = 'rgba(247,222,165,0.9)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy - radius - 9, 4.5, 0, TAU);
    g.stroke();

    return node;
  }

  function makeMoonSprite() {
    const size = 192;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const cx = size * 0.48;
    const cy = size * 0.5;
    const radius = size * 0.255;

    const disc = g.createRadialGradient(
      cx - radius * 0.35,
      cy - radius * 0.38,
      radius * 0.05,
      cx,
      cy,
      radius
    );
    disc.addColorStop(0, 'rgba(255,252,237,1)');
    disc.addColorStop(0.55, 'rgba(251,241,212,0.97)');
    disc.addColorStop(0.88, 'rgba(232,214,176,0.92)');
    disc.addColorStop(1, 'rgba(218,198,157,0.72)');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(cx, cy, radius, 0, TAU);
    g.fill();

    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(cx + size * 0.054, cy - size * 0.022, radius * 0.96, 0, TAU);
    g.fill();

    return node;
  }

  function makeMoonHaloSprite() {
    const size = 320;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(252,240,210,0.22)');
    gradient.addColorStop(0.16, 'rgba(247,231,198,0.12)');
    gradient.addColorStop(0.45, 'rgba(234,220,192,0.035)');
    gradient.addColorStop(1, 'rgba(224,211,186,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return node;
  }

  function makeSnowGlowSprite() {
    const size = 64;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,0.92)');
    gradient.addColorStop(0.13, 'rgba(244,251,252,0.52)');
    gradient.addColorStop(0.4, 'rgba(225,243,246,0.12)');
    gradient.addColorStop(1, 'rgba(219,241,245,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return node;
  }

  function makeSnowCrystalSprite() {
    const size = 64;
    const node = makeCanvas(size);
    const g = node.getContext('2d');
    const c = size / 2;
    g.translate(c, c);
    g.strokeStyle = 'rgba(238,250,252,0.6)';
    g.lineWidth = 1;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      g.save();
      g.rotate(i * Math.PI / 3);
      g.beginPath();
      g.moveTo(0, 1.5);
      g.lineTo(0, c * 0.79);
      g.stroke();
      g.beginPath();
      g.moveTo(0, c * 0.4);
      g.lineTo(c * 0.13, c * 0.29);
      g.moveTo(0, c * 0.57);
      g.lineTo(c * 0.16, c * 0.43);
      g.stroke();
      g.restore();
    }
    return node;
  }

  function buildSprites() {
    for (const [name, rgb] of Object.entries(PALETTES)) {
      sprites.glow[name] = makeGlowSprite(rgb);
      sprites.flare[name] = makeFlareSprite(rgb);
    }
    sprites.aurora = [
      makeAuroraSprite(0xA13021, [95, 255, 196], [73, 165, 255]),
      makeAuroraSprite(0xA1303B, [123, 145, 255], [80, 232, 208])
    ];
    sprites.cameo = [
      makeCameoFrame(0),
      makeCameoFrame(1),
      makeCameoFrame(2)
    ];
    sprites.snow = makeSnowGlowSprite();
    sprites.crystal = makeSnowCrystalSprite();
    sprites.moon = makeMoonSprite();
    sprites.moonHalo = makeMoonHaloSprite();
    sprites.nebulaIce = makeNebulaSprite([56, 118, 121], 11);
    sprites.nebulaRose = makeNebulaSprite([124, 66, 88], 27);
    sprites.nebulaWarm = makeNebulaSprite([112, 82, 54], 47);
    sprites.bokeh = makeGlowSprite([220, 238, 241]);
  }

  /* -------------------------------------------------------------------------
     Layout
     ------------------------------------------------------------------------- */

  function calculateLayout(w, h) {
    const portrait = h > w * 1.08;
    const short = h < 590;
    let treeH;
    let baseY;

    if (portrait) {
      treeH = Math.min(h * 0.55, w * 1.16);
      baseY = h * 0.79;
    } else if (short) {
      treeH = Math.min(h * 0.6, w * 0.58);
      baseY = h * 0.875;
    } else {
      treeH = Math.min(h * 0.61, w * 0.56);
      baseY = h * 0.834;
    }

    // Reserve room for the actual caption, including a second line on short phones.
    const caption = document.querySelector('.wish-cn');
    if (caption) {
      const captionTop = caption.parentElement.offsetTop + caption.offsetTop;
      const shift = Math.max(0, baseY + treeH * 0.017 + 12 - captionTop);
      baseY -= shift;
      treeH -= shift;
    }
    const cx = w * 0.5;
    const topY = baseY - treeH;
    const horizon = Math.min(h * 0.84, baseY - treeH * 0.135);
    const moonR = clamp(treeH * 0.046, 18, 37);
    const treeXScale = clamp((w * 0.96) / (0.92 * treeH), 0.78, 1);

    return {
      w,
      h,
      portrait,
      short,
      cx,
      baseY,
      topY,
      treeH,
      treeXScale,
      horizon,
      moonX: cx - Math.min(w * 0.26, treeH * 0.68),
      moonY: topY - treeH * 0.018,
      moonR
    };
  }

  /* -------------------------------------------------------------------------
     Starfield, snow, pines, glints
     ------------------------------------------------------------------------- */

  function buildStars(layout) {
    const random = mulberry32(0x51A7C0DE);
    const count = Math.round(clamp((layout.w * layout.h) / 6800, 130, 330));
    const stars = [];

    for (let i = 0; i < count; i += 1) {
      const depth = 0.2 + random() * 0.8;
      const roll = random();
      let color = 'rgba(233,244,245,0.9)';
      if (roll > 0.9) color = 'rgba(249,225,183,0.9)';
      else if (roll > 0.8) color = 'rgba(234,206,220,0.82)';

      stars.push({
        x: random(),
        y: Math.pow(random(), 1.4) * 0.82,
        r: 0.36 + depth * 1.05 + Math.pow(random(), 5) * 1.1,
        alpha: 0.18 + depth * 0.58,
        phase: random() * TAU,
        speed: 0.35 + random() * 1.3,
        depth,
        color,
        flare: random() > 0.93,
        big: random() > 0.97
      });
    }

    return stars;
  }

  function buildSnow(layout) {
    const random = mulberry32(0xB1225);
    const count = Math.round(clamp((layout.w * layout.h) / 6400, 120, 250));
    const flakes = [];

    for (let i = 0; i < count; i += 1) {
      const depth = 0.18 + random() * 0.82;
      const tintRoll = random();
      flakes.push({
        x: random(),
        y: random(),
        depth,
        radius: 0.3 + depth * 2.1 + Math.pow(random(), 3) * 1.3,
        speed: 0.012 + depth * 0.032 + random() * 0.012,
        sway: 0.0015 + random() * 0.0045,
        swaySpeed: 0.32 + random() * 0.8,
        phase: random() * TAU,
        alpha: 0.1 + depth * 0.46,
        crystal: random() > 0.93,
        bokeh: random() > 0.958,
        tint: tintRoll > 0.76 ? 'gold' : (tintRoll > 0.5 ? 'rose' : 'ice')
      });
    }

    return flakes;
  }

  function buildMotes(layout) {
    const random = mulberry32(0x51E9F);
    const motes = [];
    const count = layout.portrait ? 40 : 68;
    for (let i = 0; i < count; i += 1) {
      motes.push({
        x: (random() - 0.5) * 1.1,
        y: random() * 1.12,
        speed: 0.009 + random() * 0.025,
        sway: 0.012 + random() * 0.04,
        swaySpeed: 0.18 + random() * 0.38,
        phase: random() * TAU,
        size: 0.6 + random() * 1.7,
        alpha: 0.14 + random() * 0.44,
        color: random() > 0.68 ? 'gold' : (random() > 0.42 ? 'rose' : 'ice')
      });
    }
    return motes;
  }

  function buildPines(layout) {
    const random = mulberry32(0xF1E131);
    const pines = [];
    const count = layout.portrait ? 16 : 26;
    for (let i = 0; i < count; i += 1) {
      let x;
      if (random() < 0.68) {
        const left = random() > 0.5;
        const edge = Math.pow(random(), 1.2);
        x = left
          ? layout.w * (0.018 + edge * 0.24)
          : layout.w * (0.982 - edge * 0.24);
      } else {
        x = layout.w * (0.28 + random() * 0.44);
      }
      const height = layout.h * (0.014 + Math.pow(random(), 1.35) * 0.066);
      const y = layout.horizon + layout.h * (0.006 + random() * 0.028);
      pines.push({
        x,
        y,
        h: height,
        alpha: 0.12 + random() * 0.27,
        lean: (random() - 0.5) * 0.17
      });
    }
    return pines;
  }

  function buildGlints(layout) {
    const random = mulberry32(0x6A17);
    const glints = [];
    const count = layout.portrait ? 58 : 96;
    for (let i = 0; i < count; i += 1) {
      const central = random() < 0.36;
      const x = central ? 0.5 + (random() - 0.5) * 0.36 : random();
      const y = central
        ? clamp((layout.baseY + (random() - 0.4) * layout.treeH * 0.11) / layout.h, 0.82, 0.97)
        : clamp(
          (layout.horizon + Math.pow(random(), 0.72) * (layout.h - layout.horizon)) / layout.h,
          0.78,
          0.995
        );
      glints.push({
        x,
        y,
        phase: random() * TAU,
        speed: 0.55 + random() * 1.7,
        size: 0.7 + Math.pow(random(), 2.2) * 2.5,
        alpha: 0.2 + random() * 0.5,
        flare: random() > 0.88
      });
    }
    return glints;
  }

  /* -------------------------------------------------------------------------
     Christmas tree data
     ------------------------------------------------------------------------- */

  function treeRadiusAt(t) {
    return 0.46 * Math.pow(clamp(1 - t), 0.92);
  }

  function chooseFoliageColor(warm, random) {
    const roll = random();
    if (warm) {
      if (roll < 0.42) return 'rose';
      if (roll < 0.55) return 'pink';
      if (roll < 0.6) return 'gold';
      return 'silver';
    }
    if (roll < 0.3) return 'ice';
    if (roll < 0.36) return 'mint';
    if (roll < 0.4) return 'gold';
    return 'silver';
  }

  function buildTreeData() {
    for (const name of ['rose', 'gold', 'ice', 'ruby', 'emerald']) {
      sprites.bauble[name] = makeBaubleSprite(PALETTES[name]);
    }
    sprites.bough.cool = [0x51F0A1, 0x51F0A2, 0x51F0A3].map(seed => makeBoughSprite(seed, false));
    sprites.bough.warm = [0x51F0B1, 0x51F0B2, 0x51F0B3].map(seed => makeBoughSprite(seed, true));
    const random = mulberry32(0xC0FFEE);
    const points = [];
    const branches = [];
    const bodyBranches = [];
    const garland = [];
    const garlandBulbs = [];
    const ornaments = [];
    const levels = 28;

    function makeParticle(x, y, z, t, warm, options = {}) {
      return {
        x,
        y,
        z,
        t,
        color: options.color || chooseFoliageColor(warm, random),
        size: options.size ?? (0.5 + Math.pow(random(), 1.7) * 1.3),
        alpha: options.alpha ?? (0.18 + random() * 0.52),
        phase: random() * TAU,
        speed: 0.5 + random() * 1.5,
        flare: options.flare ?? random() > 0.975
      };
    }

    for (let level = 0; level < levels; level += 1) {
      const heightT = 0.032 + (level / (levels - 1)) * 0.894;
      const coneR = treeRadiusAt(heightT);
      const branchCount = Math.max(6, Math.round(8 + 10 * (1 - heightT)));
      const offset = level * 2.399 + (random() - 0.5) * 0.25;

      for (let branchIndex = 0; branchIndex < branchCount; branchIndex += 1) {
        const angle = offset + (branchIndex / branchCount) * TAU + (random() - 0.5) * 0.13;
        const warmth = Math.cos(angle + 0.6) + (random() - 0.5) * 0.65 > 0;
        const length = coneR * (0.67 + random() * 0.33);
        const branchBase = heightT + (random() - 0.5) * 0.032;
        const droop = 0.025 + (1 - heightT) * 0.069 + random() * 0.022;
        const branchPoints = [];
        const branchT = clamp(heightT, 0.01, 0.965);

        for (let step = 0; step < 4; step += 1) {
          const u = step / 3;
          const radius = Math.max(0.003, length * (0.055 + u * 0.945));
          const a = angle + (random() - 0.5) * 0.035;
          const x = Math.cos(a) * radius;
          const z = Math.sin(a) * radius;
          const y = branchBase + 0.012 - droop * u * u + (random() - 0.5) * 0.007;
          const t = clamp(y, 0.008, 0.988);
          branchPoints.push({ x, y, z, t });

          const jitter = 0.0035 + u * 0.007;
          points.push(
            makeParticle(
              x + (random() - 0.5) * jitter,
              y + (random() - 0.5) * jitter * 0.9,
              z + (random() - 0.5) * jitter,
              t,
              warmth,
              {
                size: (step === 3 ? 1.28 : 0.66) + random() * 1.16,
                alpha: (0.24 + random() * 0.54) * (0.62 + u * 0.38),
                flare: step === 3 && random() > 0.93
              }
            )
          );
        }

        const tip = branchPoints[3];
        points.push(
          makeParticle(
            tip.x + (random() - 0.5) * 0.008,
            tip.y + (random() - 0.5) * 0.006,
            tip.z + (random() - 0.5) * 0.008,
            branchT,
            warmth,
            {
              color: warmth ? (random() > 0.36 ? 'rose' : 'pink') : (random() > 0.58 ? 'ice' : 'silver'),
              size: 1.22 + random() * 1.18,
              alpha: 0.46 + random() * 0.46,
              flare: random() > 0.86
            }
          )
        );

        const needleCount = random() > 0.35 ? 3 : 2;
        for (let needle = 0; needle < needleCount; needle += 1) {
          const u = 0.38 + random() * 0.6;
          const radius = length * u;
          const a = angle + (random() - 0.5) * (0.18 + (1 - u) * 0.18);
          const x = Math.cos(a) * radius;
          const z = Math.sin(a) * radius;
          const y = branchBase + 0.012 - droop * u * u + (random() - 0.5) * 0.044;
          const t = clamp(y, 0.006, 0.99);
          points.push(
            makeParticle(x, y, z, t, warmth, {
              size: 0.6 + random() * 1.22,
              alpha: 0.22 + random() * 0.46
            })
          );
        }

        const branch = {
          points: branchPoints,
          t: branchT,
          warm: warmth ? 1 : 0,
          phase: random() * TAU
        };
        branches.push(branch);
        bodyBranches.push({
          ...branch,
          variant: (level * 7 + branchIndex) % 3,
          scale: 0.9 + random() * 0.12
        });
      }
    }

    // A loose drift of needles inside the cone gives the tree body and depth.
    for (let i = 0; i < 680; i += 1) {
      let t;
      if (random() < 0.6) {
        const level = Math.floor(random() * levels);
        t = 0.032 + (level / (levels - 1)) * 0.894 + (random() - 0.5) * 0.04;
      } else {
        t = 0.03 + random() * 0.92;
      }
      t = clamp(t, 0.02, 0.955);
      const coneR = treeRadiusAt(t);
      const radius = coneR * (0.34 + Math.pow(random(), 0.32) * 0.65);
      const angle = random() * TAU;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = t + (random() - 0.5) * 0.032;
      const warmth = Math.cos(angle + 0.6) + (random() - 0.5) * 0.7 > 0;
      points.push(
        makeParticle(x, y, z, clamp(y, 0.008, 0.987), warmth, {
          size: 0.4 + random() * 1.04,
          alpha: 0.16 + random() * 0.44,
          flare: random() > 0.994
        })
      );
    }

    // Extra low skirt: the widest part of the tree needs more matter.
    for (let i = 0; i < 320; i += 1) {
      const t = 0.028 + Math.pow(random(), 1.38) * 0.64;
      const coneR = treeRadiusAt(t);
      const radius = coneR * (0.4 + Math.pow(random(), 0.3) * 0.6);
      const angle = random() * TAU;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = t + (random() - 0.5) * 0.045;
      const warmth = Math.cos(angle + 0.6) + (random() - 0.5) * 0.75 > 0;
      points.push(
        makeParticle(x, y, z, clamp(y, 0.008, 0.987), warmth, {
          size: 0.42 + random() * 1.02,
          alpha: 0.15 + random() * 0.42
        })
      );
    }

    // A crown of brighter, crystalline points to catch the eye.
    for (let i = 0; i < 68; i += 1) {
      const t = 0.1 + random() * 0.78;
      const coneR = treeRadiusAt(t);
      const radius = coneR * (0.82 + random() * 0.18);
      const angle = random() * TAU;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = t + (random() - 0.5) * 0.026;
      const warm = Math.cos(angle + 0.6) + (random() - 0.5) * 0.7 > 0;
      points.push(
        makeParticle(x, y, z, clamp(y, 0.008, 0.98), warm, {
          color: warm ? (random() > 0.34 ? 'rose' : 'pink') : (random() > 0.46 ? 'ice' : 'silver'),
          size: 1.45 + random() * 1.42,
          alpha: 0.64 + random() * 0.3,
          flare: true
        })
      );
    }

    // A single golden spiral of fairy lights.
    const spiralCount = 205;
    for (let i = 0; i < spiralCount; i += 1) {
      const u = i / (spiralCount - 1);
      const t = 0.058 + u * 0.875;
      const angle = 1.15 + u * TAU * 4.35;
      const radius = treeRadiusAt(t) * 1.015 + 0.002;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = t + Math.sin(u * TAU * 8.2) * 0.006;
      const point = {
        x,
        y,
        z,
        t,
        phase: random() * TAU,
        speed: 0.8 + random() * 1.6
      };
      garland.push(point);

      if (i % 4 === 0) {
        garlandBulbs.push({
          ...point,
          color: random() > 0.84 ? 'rose' : (random() > 0.68 ? 'ice' : 'gold'),
          size: 1.35 + random() * 2.2,
          alpha: 0.5 + random() * 0.4
        });
      }
    }

    // Solid, hanging ornaments tucked into the branches.
    const ornamentColors = ['gold', 'rose', 'ice', 'ruby', 'emerald', 'gold', 'ice', 'rose'];
    for (let i = 0; i < 16; i += 1) {
      const t = 0.14 + (i / 15) * 0.7 + (random() - 0.5) * 0.04;
      const angle = i * 2.399 + random() * 0.45;
      const radius = treeRadiusAt(t) * (0.82 + random() * 0.14);
      ornaments.push({
        x: Math.cos(angle) * radius,
        y: t,
        z: Math.sin(angle) * radius,
        t,
        color: ornamentColors[i % ornamentColors.length],
        size: 0.5 + random() * 0.34,
        phase: random() * TAU,
        speed: 0.35 + random() * 0.55,
        alpha: 0.82 + random() * 0.16
      });
    }

    return { points, branches, bodyBranches, garland, garlandBulbs, ornaments };
  }

  /* -------------------------------------------------------------------------
     Scene sizing
     ------------------------------------------------------------------------- */

  function resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(320, window.innerHeight);
    const area = w * h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(3_000_000 / area)));

    state.width = w;
    state.height = h;
    state.dpr = dpr;
    state.layout = calculateLayout(w, h);
    state.figures.resize(state.layout);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (state.fir) {
      state.fir.resize(state.layout, dpr);
      state.foreground.canvas.width = canvas.width;
      state.foreground.canvas.height = canvas.height;
      state.foreground.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#010304');
    sky.addColorStop(0.36, '#020607');
    sky.addColorStop(0.68, '#04090a');
    sky.addColorStop(1, '#010303');
    state.sky = sky;

    state.stars = buildStars(state.layout);
    state.snow = buildSnow(state.layout);
    state.motes = buildMotes(state.layout);
    state.pines = buildPines(state.layout);
    state.glints = buildGlints(state.layout);
    buildMountainsLayer();
    if (state.tree) buildTreeBodyLayer();
    buildGiftLayer();

    if (state.reduced || stillMode) drawFrame(state.startTime, 1, 1 / 60);
  }

  /* -------------------------------------------------------------------------
     Background
     ------------------------------------------------------------------------- */

  function drawSky(time) {
    const { w, h, cx, topY, treeH, moonX, moonY, moonR } = state.layout;
    const px = state.pointer.x;
    const py = state.pointer.y;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = state.sky;
    ctx.fillRect(0, 0, w, h);

    // Soft atmospheric colour, kept low so the tree remains the subject.
    ctx.globalCompositeOperation = 'screen';
    const drift = Math.sin(time * 0.075) * w * 0.018;
    ctx.globalAlpha = 0.45 + Math.sin(time * 0.11) * 0.08;
    drawSprite(sprites.nebulaIce, w * 0.29 + drift + px * 14, h * 0.34 - py * 7, w * 0.82, h * 0.62);
    ctx.globalAlpha = 0.36 + Math.sin(time * 0.09 + 2) * 0.06;
    drawSprite(sprites.nebulaRose, w * 0.74 - drift * 0.7 + px * 20, h * 0.51 + py * 6, w * 0.7, h * 0.57);
    ctx.globalAlpha = 0.26 + Math.sin(time * 0.065 + 4) * 0.05;
    drawSprite(sprites.nebulaWarm, cx + drift * 0.4, topY + treeH * 0.55, treeH * 0.92, treeH * 0.9);

    // Long ribbons of aurora drift above the horizon.
    ctx.globalCompositeOperation = 'screen';
    const auroraDrift = Math.sin(time * 0.045) * w * 0.02;
    ctx.save();
    ctx.translate(w * 0.52 + auroraDrift + px * 11, h * 0.31 - py * 5);
    ctx.rotate(-0.055 + Math.sin(time * 0.06) * 0.014);
    ctx.globalAlpha = 0.62 + Math.sin(time * 0.12) * 0.06;
    ctx.drawImage(sprites.aurora[0], -w * 0.62, -h * 0.3, w * 1.24, h * 0.6);
    ctx.restore();

    ctx.save();
    ctx.translate(w * 0.47 - auroraDrift * 0.6 + px * 7, h * 0.42 - py * 3);
    ctx.scale(-1, 1);
    ctx.rotate(0.06 + Math.sin(time * 0.05 + 1.4) * 0.012);
    ctx.globalAlpha = 0.34 + Math.sin(time * 0.09 + 2.3) * 0.05;
    ctx.drawImage(sprites.aurora[1], -w * 0.53, -h * 0.23, w * 1.06, h * 0.48);
    ctx.restore();
    ctx.globalCompositeOperation = 'screen';

    // Moon halo and crescent.
    const halo = 1 + Math.sin(time * 0.55) * 0.035;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.78;
    drawSprite(
      sprites.moonHalo,
      moonX + px * 4,
      moonY + py * 3,
      moonR * 10.5 * halo,
      moonR * 10.5 * halo
    );
    ctx.globalAlpha = 0.93;
    const moonSize = moonR / 0.255;
    drawSprite(sprites.moon, moonX + px * 5, moonY + py * 4, moonSize, moonSize);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawSprite(sprite, cx, cy, width, height = width) {
    ctx.drawImage(sprite, cx - width / 2, cy - height / 2, width, height);
  }

  function drawStars(time) {
    const { w, h } = state.layout;
    const px = state.pointer.x;
    const py = state.pointer.y;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const star of state.stars) {
      const twinkle = 0.48 + 0.52 * Math.pow(0.5 + 0.5 * Math.sin(time * star.speed + star.phase), 2.2);
      const x = star.x * w + px * star.depth * 13;
      const y = star.y * h + py * star.depth * 8;
      const alpha = star.alpha * twinkle;

      if (star.big) {
        ctx.globalAlpha = alpha * 0.38;
        drawSprite(sprites.glow.silver, x, y, star.r * 13, star.r * 13);
      }

      if (star.flare && twinkle > 0.72) {
        ctx.globalAlpha = alpha * 0.38;
        drawSprite(sprites.flare.silver, x, y, star.r * 18, star.r * 18);
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMeteors(time) {
    if (state.reduced) return;
    const { w, h } = state.layout;

    if (time > state.nextMeteor && time > TIMING.final / 1000 + 1) {
      const fromLeft = Math.random() > 0.35;
      state.meteors.push({
        age: 0,
        life: 1.25 + Math.random() * 0.4,
        x: fromLeft ? w * (0.08 + Math.random() * 0.24) : w * (0.55 + Math.random() * 0.32),
        y: h * (0.07 + Math.random() * 0.18),
        vx: (fromLeft ? 1 : -1) * w * (0.22 + Math.random() * 0.08),
        vy: h * (0.07 + Math.random() * 0.04),
        alpha: 0.5 + Math.random() * 0.32
      });
      state.nextMeteor = time + 13 + Math.random() * 14;
    }

    if (!state.meteors.length) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = state.meteors.length - 1; i >= 0; i -= 1) {
      const meteor = state.meteors[i];
      const progress = clamp(meteor.age / meteor.life);
      const fade = Math.sin(progress * Math.PI);
      const x = meteor.x + meteor.vx * progress;
      const y = meteor.y + meteor.vy * progress;
      const tailX = x - meteor.vx * 0.14;
      const tailY = y - meteor.vy * 0.14;
      const gradient = ctx.createLinearGradient(tailX, tailY, x, y);
      gradient.addColorStop(0, 'rgba(238,245,241,0)');
      gradient.addColorStop(0.7, `rgba(232,243,240,${0.34 * fade * meteor.alpha})`);
      gradient.addColorStop(1, `rgba(255,250,231,${0.86 * fade * meteor.alpha})`);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 0.7 * fade * meteor.alpha;
      drawSprite(sprites.glow.silver, x, y, 9, 9);
    }
    ctx.restore();
  }

  /* -------------------------------------------------------------------------
     Ground
     ------------------------------------------------------------------------- */

  function drawBackgroundGround(time) {
    const { w, h, horizon, baseY, cx, treeH } = state.layout;
    const px = state.pointer.x;
    const py = state.pointer.y;

    ctx.save();

    // Blue mountain silhouettes catch the aurora light.
    if (state.mountainsLayer) {
      const mountains = state.mountainsLayer;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(
        mountains.layer,
        mountains.left + px * 7,
        mountains.top + py * 2,
        mountains.width,
        mountains.height
      );
    }

    // Distant ridge behind the snow field.
    const ridge = ctx.createLinearGradient(0, horizon - h * 0.04, 0, h);
    ridge.addColorStop(0, 'rgba(6,14,16,0.2)');
    ridge.addColorStop(0.28, 'rgba(4,10,12,0.84)');
    ridge.addColorStop(1, 'rgba(2,6,7,0.96)');
    ctx.fillStyle = ridge;
    ctx.beginPath();
    ctx.moveTo(0, horizon + h * 0.025);
    ctx.bezierCurveTo(w * 0.16, horizon - h * 0.014, w * 0.28, horizon + h * 0.028, w * 0.44, horizon + h * 0.009);
    ctx.bezierCurveTo(w * 0.61, horizon - h * 0.02, w * 0.78, horizon + h * 0.021, w, horizon - h * 0.006);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // A hazy ribbon of distant light just above the snow.
    const haze = ctx.createLinearGradient(0, horizon - h * 0.055, 0, horizon + h * 0.085);
    haze.addColorStop(0, 'rgba(196,215,208,0)');
    haze.addColorStop(0.42, 'rgba(191,211,206,0.13)');
    haze.addColorStop(0.64, 'rgba(236,219,190,0.085)');
    haze.addColorStop(1, 'rgba(180,202,197,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - h * 0.06, w, h * 0.15);

    // Pines at the edges, almost dissolved into the night.
    for (const pine of state.pines) {
      drawPine(pine);
    }

    // A breath of fog keeps the far tree line soft.
    const lowFog = ctx.createLinearGradient(0, horizon + h * 0.006, 0, horizon + h * 0.07);
    lowFog.addColorStop(0, 'rgba(158,187,183,0)');
    lowFog.addColorStop(0.36, 'rgba(158,187,183,0.055)');
    lowFog.addColorStop(1, 'rgba(158,187,183,0)');
    ctx.fillStyle = lowFog;
    ctx.fillRect(0, horizon, w, h * 0.08);

    // Snow field.
    ctx.globalCompositeOperation = 'source-over';
    const snowfield = ctx.createLinearGradient(0, horizon, 0, h);
    snowfield.addColorStop(0, 'rgba(32,51,52,0.92)');
    snowfield.addColorStop(0.28, 'rgba(19,33,35,0.97)');
    snowfield.addColorStop(0.66, 'rgba(9,17,19,0.99)');
    snowfield.addColorStop(1, 'rgba(3,7,8,0.995)');
    ctx.fillStyle = snowfield;
    ctx.beginPath();
    ctx.moveTo(0, horizon + h * 0.047);
    ctx.bezierCurveTo(w * 0.24, horizon + h * 0.012, w * 0.37, horizon + h * 0.04, w * 0.52, horizon + h * 0.02);
    ctx.bezierCurveTo(w * 0.7, horizon - h * 0.005, w * 0.83, horizon + h * 0.039, w, horizon + h * 0.019);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // A wide, low breath of cold light lies across the snow.
    const snowWash = ctx.createRadialGradient(w * 0.5, horizon + h * 0.08, 0, w * 0.5, horizon + h * 0.08, w * 0.55);
    snowWash.addColorStop(0, 'rgba(177,209,205,0.12)');
    snowWash.addColorStop(0.46, 'rgba(144,184,183,0.05)');
    snowWash.addColorStop(1, 'rgba(132,172,171,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = snowWash;
    ctx.fillRect(0, horizon - h * 0.01, w, h * 0.32);

    // A cool echo of the aurora lies across the snow.
    const auroraReflection = ctx.createLinearGradient(0, horizon, 0, h);
    auroraReflection.addColorStop(0, 'rgba(64,174,163,0.02)');
    auroraReflection.addColorStop(0.35, 'rgba(58,149,151,0.07)');
    auroraReflection.addColorStop(0.7, 'rgba(50,120,124,0.025)');
    auroraReflection.addColorStop(1, 'rgba(50,120,124,0)');
    ctx.fillStyle = auroraReflection;
    ctx.fillRect(0, horizon, w, h - horizon);

    // Pale rim where the moon catches the crest.
    ctx.globalAlpha = 0.42;
    const rim = ctx.createLinearGradient(0, horizon, 0, horizon + h * 0.04);
    rim.addColorStop(0, 'rgba(202,224,216,0.22)');
    rim.addColorStop(1, 'rgba(202,224,216,0)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, horizon + h * 0.047);
    ctx.bezierCurveTo(w * 0.24, horizon + h * 0.012, w * 0.37, horizon + h * 0.04, w * 0.52, horizon + h * 0.02);
    ctx.bezierCurveTo(w * 0.7, horizon - h * 0.005, w * 0.83, horizon + h * 0.039, w, horizon + h * 0.019);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // The tree's light spills onto the snow.
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(cx, baseY + treeH * 0.007);
    ctx.scale(1, 0.27);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, treeH * 0.48);
    pool.addColorStop(0, 'rgba(248,208,167,0.32)');
    pool.addColorStop(0.2, 'rgba(244,183,194,0.18)');
    pool.addColorStop(0.48, 'rgba(150,211,211,0.11)');
    pool.addColorStop(0.76, 'rgba(124,192,193,0.035)');
    pool.addColorStop(1, 'rgba(116,186,190,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, treeH * 0.48, 0, TAU);
    ctx.fill();
    ctx.restore();

    // A last touch of blue-white moonlight on the left-hand snow.
    const moonWash = ctx.createRadialGradient(
      state.layout.moonX + px * 7,
      baseY + h * 0.06,
      0,
      state.layout.moonX + px * 7,
      baseY + h * 0.06,
      w * 0.3
    );
    moonWash.addColorStop(0, 'rgba(201,225,224,0.11)');
    moonWash.addColorStop(0.5, 'rgba(173,208,210,0.04)');
    moonWash.addColorStop(1, 'rgba(173,208,210,0)');
    ctx.fillStyle = moonWash;
    ctx.fillRect(0, horizon, w * 0.6, h - horizon);

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawPine(pine) {
    const { x, y, h, alpha, lean } = pine;
    const width = h * 0.34;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(3,9,10,${alpha})`;
    for (let tier = 0; tier < 5; tier += 1) {
      const top = y - h + h * tier * 0.165;
      const base = y - h + h * (tier + 1) * 0.27;
      const spread = width * (0.36 + tier * 0.19);
      ctx.beginPath();
      ctx.moveTo(x + lean * tier + 0.5, top);
      ctx.lineTo(x - spread, base + h * 0.09);
      ctx.lineTo(x + spread, base + h * 0.09);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = `rgba(3,8,9,${alpha * 0.9})`;
    ctx.fillRect(x - 0.7, y - h * 0.12, 1.4, h * 0.13);

    // A thin moonlit edge on the snowy branches.
    ctx.globalAlpha = alpha * 0.2;
    ctx.strokeStyle = 'rgba(181,211,207,0.55)';
    ctx.lineWidth = 0.45;
    for (let tier = 0; tier < 5; tier += 1) {
      const top = y - h + h * tier * 0.165;
      const base = y - h + h * (tier + 1) * 0.27;
      const spread = width * (0.36 + tier * 0.19);
      ctx.beginPath();
      ctx.moveTo(x + lean * tier + 0.5, top);
      ctx.lineTo(x - spread, base + h * 0.09);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGifts(growth, time) {
    if (!state.giftLayer || growth <= 0.03) return;
    const gift = state.giftLayer;
    const reveal = smoothstep(0.03, 0.24, growth);
    const settle = (1 - smoothstep(0.03, 0.36, growth)) * 10;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(gift.left + gift.width / 2, gift.top + gift.height * 0.74);
    ctx.scale(1, 0.18);
    const groundGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, gift.width * 0.52);
    groundGlow.addColorStop(0, `rgba(255,213,156,${0.2 * reveal})`);
    groundGlow.addColorStop(0.4, `rgba(232,174,153,${0.08 * reveal})`);
    groundGlow.addColorStop(1, 'rgba(146,190,185,0)');
    ctx.fillStyle = groundGlow;
    ctx.fillRect(-gift.width, -gift.width, gift.width * 2, gift.width * 2);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = reveal * 0.98;
    ctx.drawImage(
      gift.layer,
      gift.left,
      gift.top + settle,
      gift.width,
      gift.height
    );

    ctx.globalCompositeOperation = 'lighter';
    for (const glint of gift.glints) {
      const twinkle = Math.pow(0.5 + 0.5 * Math.sin(time * 1.5 + glint.phase), 3);
      ctx.globalAlpha = reveal * (0.12 + twinkle * 0.4);
      drawSprite(
        sprites.glow.gold,
        gift.left + glint.x,
        gift.top + settle + glint.y,
        glint.size * 8,
        glint.size * 8
      );
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawForeground(time) {
    const { w, h, baseY, treeH, cx } = state.layout;
    const crestY = (x) => {
      const mound = Math.exp(-Math.pow((x - cx) / (w * 0.16), 2)) * h * 0.019;
      return (
        baseY + h * 0.006
        + Math.sin(x * 0.0068 + 0.8) * h * 0.009
        + Math.sin(x * 0.018 + 2.1) * h * 0.0035
        - mound
      );
    };

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    const foreground = ctx.createLinearGradient(0, baseY, 0, h);
    foreground.addColorStop(0, 'rgba(27,42,43,0.97)');
    foreground.addColorStop(0.28, 'rgba(14,24,26,0.99)');
    foreground.addColorStop(0.72, 'rgba(5,10,11,0.998)');
    foreground.addColorStop(1, '#010303');
    ctx.fillStyle = foreground;
    ctx.beginPath();
    ctx.moveTo(0, crestY(0));
    const step = Math.max(60, w / 10);
    for (let x = 0; x <= w + step; x += step) {
      const xx = Math.min(w, x);
      const y = crestY(xx);
      if (xx === 0) ctx.lineTo(xx, y);
      else {
        const prevX = Math.max(0, xx - step);
        const prevY = crestY(prevX);
        const midX = (prevX + xx) / 2;
        const midY = (prevY + y) / 2 + Math.sin((prevX + xx) * 0.011) * h * 0.003;
        ctx.quadraticCurveTo(midX, midY, xx, y);
      }
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Snow catching a little coloured light from the tree.
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    const crestGlow = ctx.createRadialGradient(cx, baseY + h * 0.018, 0, cx, baseY + h * 0.018, treeH * 0.44);
    crestGlow.addColorStop(0, 'rgba(252,215,188,0.33)');
    crestGlow.addColorStop(0.3, 'rgba(196,231,223,0.14)');
    crestGlow.addColorStop(0.68, 'rgba(158,205,201,0.045)');
    crestGlow.addColorStop(1, 'rgba(148,194,191,0)');
    ctx.fillStyle = crestGlow;
    ctx.fillRect(cx - treeH * 0.48, baseY - h * 0.02, treeH * 0.96, h * 0.15);

    // A low drifted bank that tucks the trunk into the snow.
    const bankGlow = ctx.createRadialGradient(cx, baseY + h * 0.011, 0, cx, baseY + h * 0.011, treeH * 0.22);
    bankGlow.addColorStop(0, 'rgba(236,233,222,0.17)');
    bankGlow.addColorStop(0.36, 'rgba(199,219,215,0.06)');
    bankGlow.addColorStop(1, 'rgba(199,219,215,0)');
    ctx.fillStyle = bankGlow;
    ctx.fillRect(cx - treeH * 0.24, baseY - h * 0.012, treeH * 0.48, h * 0.07);

    // The moonlit rim of the bank.
    ctx.globalAlpha = 0.2 + Math.sin(time * 0.65) * 0.03;
    ctx.strokeStyle = 'rgba(210,232,227,0.34)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = crestY(x);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = 'rgba(235,241,231,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const y = crestY(x) + 3;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawGroundGlints(time) {
    const { w, h } = state.layout;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const glint of state.glints) {
      const twinkle = Math.pow(0.5 + 0.5 * Math.sin(time * glint.speed + glint.phase), 2.4);
      const alpha = glint.alpha * (0.35 + twinkle * 0.65);
      const x = glint.x * w + state.pointer.x * 4;
      const y = glint.y * h + state.pointer.y * 2;
      if (glint.flare && twinkle > 0.55) {
        ctx.globalAlpha = alpha * 0.62;
        drawSprite(sprites.flare.silver, x, y, glint.size * 9, glint.size * 9);
      }
      ctx.globalAlpha = alpha;
      drawSprite(sprites.glow.silver, x, y, glint.size * 5.2, glint.size * 5.2);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* -------------------------------------------------------------------------
     Tree camera and drawing
     ------------------------------------------------------------------------- */

  function getTreeCamera(time) {
    const { cx, baseY, treeH, treeXScale } = state.layout;
    const angle = 0.65 + Math.sin(time * 0.19) * 0.12 + state.pointer.x * 0.085;
    const breath = 1 + Math.sin(time * 0.52) * 0.007;
    return {
      cx,
      baseY,
      H: treeH,
      xScale: treeXScale * breath,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      time,
      pointerX: state.pointer.x,
      pointerY: state.pointer.y
    };
  }

  function treeSway(camera, y) {
    if (camera.frozen) return 0;
    const gust = 0.78 + 0.22 * Math.sin(camera.time * 0.19 + 3.1);
    const wave = Math.sin(camera.time * 0.7 + y * 2.6)
      + 0.38 * Math.sin(camera.time * 1.32 + y * 4.15);
    return wave * 0.0105 * (0.16 + y * y * 0.84) * gust;
  }

  function drawTreeHalo(growth, time) {
    const { cx, baseY, treeH } = state.layout;
    if (growth <= 0.001) return;
    const fade = smoothstep(0, 0.2, growth);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // A cool mist on one side, a warm blush on the other: one tree, two moods.
    ctx.globalAlpha = 0.34 * fade;
    const coolHaze = ctx.createRadialGradient(
      cx - treeH * 0.14,
      baseY - treeH * 0.58,
      0,
      cx - treeH * 0.14,
      baseY - treeH * 0.58,
      treeH * 0.34
    );
    coolHaze.addColorStop(0, 'rgba(120,212,219,0.13)');
    coolHaze.addColorStop(0.5, 'rgba(108,183,191,0.04)');
    coolHaze.addColorStop(1, 'rgba(108,183,191,0)');
    ctx.fillStyle = coolHaze;
    ctx.fillRect(cx - treeH * 0.52, baseY - treeH, treeH * 0.62, treeH * 0.85);

    const warmHaze = ctx.createRadialGradient(
      cx + treeH * 0.15,
      baseY - treeH * 0.38,
      0,
      cx + treeH * 0.15,
      baseY - treeH * 0.38,
      treeH * 0.33
    );
    warmHaze.addColorStop(0, 'rgba(247,158,185,0.14)');
    warmHaze.addColorStop(0.5, 'rgba(235,150,177,0.04)');
    warmHaze.addColorStop(1, 'rgba(235,150,177,0)');
    ctx.fillStyle = warmHaze;
    ctx.fillRect(cx - treeH * 0.08, baseY - treeH * 0.75, treeH * 0.62, treeH * 0.7);

    ctx.globalAlpha = 0.54 * fade;
    const halo = ctx.createRadialGradient(
      cx,
      baseY - treeH * 0.42,
      treeH * 0.03,
      cx,
      baseY - treeH * 0.42,
      treeH * 0.6
    );
    halo.addColorStop(0, 'rgba(218,244,241,0.14)');
    halo.addColorStop(0.42, 'rgba(242,199,202,0.075)');
    halo.addColorStop(0.76, 'rgba(142,203,202,0.03)');
    halo.addColorStop(1, 'rgba(100,160,164,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - treeH * 0.68, baseY - treeH, treeH * 1.36, treeH * 1.16);

    // Cool light low on the trunk, warm light near the crown.
    const low = ctx.createRadialGradient(cx, baseY, 0, cx, baseY, treeH * 0.2);
    low.addColorStop(0, 'rgba(248,213,173,0.12)');
    low.addColorStop(0.52, 'rgba(211,179,180,0.035)');
    low.addColorStop(1, 'rgba(211,179,180,0)');
    ctx.fillStyle = low;
    ctx.fillRect(cx - treeH * 0.22, baseY - treeH * 0.2, treeH * 0.44, treeH * 0.23);

    ctx.globalAlpha = (0.12 + Math.sin(time * 0.7) * 0.02) * fade;
    ctx.fillStyle = 'rgba(239,219,184,0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, treeH * 0.16, treeH * 0.018, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTreeMass(camera, growth) {
    if (growth <= 0.012) return;
    const { cx, baseY, H, xScale } = camera;
    const topT = 0.956;
    const bottomT = -0.018;
    const steps = 34;
    const revealT = clamp(growth * 1.03, 0, 1.02);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + treeSway(camera, topT) * xScale * H, baseY - topT * H);
    for (let i = 1; i <= steps; i += 1) {
      const t = topT - ((topT - bottomT) * i) / steps;
      const radius = treeRadiusAt(clamp(t, 0, 1)) * H * xScale * 0.68;
      const ripple = 1
        + Math.sin(t * 43 + 1.4) * 0.05
        + Math.sin(t * 71 - 0.7) * 0.032
        + Math.sin(t * 113 + 2.1) * 0.018;
      const x = cx + treeSway(camera, clamp(t, 0, 1)) * xScale * H + radius * ripple;
      ctx.lineTo(x, baseY - t * H);
    }
    const lowerT = bottomT;
    const lowerY = baseY - lowerT * H;
    const lowerRadius = treeRadiusAt(0) * H * xScale * 0.68;
    const lowerSway = treeSway(camera, 0) * xScale * H;
    ctx.lineTo(cx + lowerSway + lowerRadius, lowerY);
    ctx.lineTo(cx + lowerSway - lowerRadius, lowerY);
    for (let i = steps; i >= 0; i -= 1) {
      const t = topT - ((topT - bottomT) * i) / steps;
      const radius = treeRadiusAt(clamp(t, 0, 1)) * H * xScale * 0.68;
      const ripple = 1
        + Math.sin(t * 43 + 2.3) * 0.048
        + Math.sin(t * 67 + 0.3) * 0.03
        + Math.sin(t * 107 - 1.2) * 0.016;
      const x = cx + treeSway(camera, clamp(t, 0, 1)) * xScale * H - radius * ripple;
      ctx.lineTo(x, baseY - t * H);
    }
    ctx.closePath();
    ctx.clip();

    if (revealT < 1.01) {
      ctx.beginPath();
      ctx.rect(0, baseY - revealT * H, state.width, state.height);
      ctx.clip();
    }

    const body = ctx.createLinearGradient(0, baseY - H * 0.98, 0, baseY + H * 0.02);
    body.addColorStop(0, 'rgba(13,39,28,0.2)');
    body.addColorStop(0.25, 'rgba(9,31,22,0.3)');
    body.addColorStop(0.56, 'rgba(6,23,16,0.38)');
    body.addColorStop(0.84, 'rgba(4,16,11,0.46)');
    body.addColorStop(1, 'rgba(2,8,6,0.56)');
    ctx.fillStyle = body;
    ctx.fillRect(cx - H, baseY - H * 1.05, H * 2, H * 1.15);

    // A delicate cool/warm interior light, carried by the same wind.
    ctx.globalCompositeOperation = 'screen';
    const cool = ctx.createRadialGradient(
      cx - H * 0.18 + treeSway(camera, 0.58) * xScale * H,
      baseY - H * 0.57,
      0,
      cx - H * 0.18,
      baseY - H * 0.57,
      H * 0.36
    );
    cool.addColorStop(0, 'rgba(104,178,171,0.12)');
    cool.addColorStop(0.52, 'rgba(74,135,126,0.045)');
    cool.addColorStop(1, 'rgba(74,135,126,0)');
    ctx.fillStyle = cool;
    ctx.fillRect(cx - H * 0.58, baseY - H * 0.98, H * 0.65, H * 0.9);

    const warm = ctx.createRadialGradient(
      cx + H * 0.2 + treeSway(camera, 0.42) * xScale * H,
      baseY - H * 0.38,
      0,
      cx + H * 0.2,
      baseY - H * 0.38,
      H * 0.32
    );
    warm.addColorStop(0, 'rgba(184,119,133,0.1)');
    warm.addColorStop(0.55, 'rgba(143,85,100,0.034)');
    warm.addColorStop(1, 'rgba(143,85,100,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(cx - H * 0.08, baseY - H * 0.78, H * 0.62, H * 0.72);

    // A few quiet bough shadows keep the silhouette from reading as a flat cone.
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(1,7,5,0.16)';
    ctx.lineWidth = 2;
    for (let i = 1; i <= 7; i += 1) {
      const t = i / 8;
      const y = baseY - t * H * 0.96;
      const radius = treeRadiusAt(t * 0.92) * H * xScale;
      ctx.beginPath();
      ctx.moveTo(cx - radius * 0.92 + treeSway(camera, t) * xScale * H, y);
      ctx.quadraticCurveTo(
        cx + treeSway(camera, t) * xScale * H,
        y + H * 0.02,
        cx + radius * 0.92 + treeSway(camera, t) * xScale * H,
        y
      );
      ctx.stroke();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTreeTrunk(camera, growth) {
    const reveal = smoothstep(0.03, 0.24, growth);
    if (reveal <= 0.001) return;
    const { cx, baseY, H } = camera;
    const topT = 0.16;
    const bottomT = -0.012;
    const topX = cx + treeSway(camera, topT) * camera.xScale * H;
    const bottomX = cx + treeSway(camera, 0.01) * camera.xScale * H;
    const topY = baseY - topT * H;
    const bottomY = baseY - bottomT * H;
    const topWidth = H * 0.012;
    const bottomWidth = H * 0.027;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = reveal;
    const trunk = ctx.createLinearGradient(bottomX - bottomWidth, bottomY, bottomX + bottomWidth, topY);
    trunk.addColorStop(0, 'rgba(5,10,8,0.96)');
    trunk.addColorStop(0.35, 'rgba(25,21,15,0.98)');
    trunk.addColorStop(0.7, 'rgba(35,29,20,0.96)');
    trunk.addColorStop(1, 'rgba(13,15,11,0.92)');
    ctx.fillStyle = trunk;
    ctx.beginPath();
    ctx.moveTo(topX - topWidth * 0.55, topY);
    ctx.bezierCurveTo(
      topX - topWidth * 0.9,
      topY + H * 0.08,
      bottomX - bottomWidth * 0.75,
      bottomY - H * 0.05,
      bottomX - bottomWidth,
      bottomY
    );
    ctx.quadraticCurveTo(bottomX, bottomY + H * 0.008, bottomX + bottomWidth, bottomY);
    ctx.bezierCurveTo(
      bottomX + bottomWidth * 0.7,
      bottomY - H * 0.06,
      topX + topWidth * 0.85,
      topY + H * 0.08,
      topX + topWidth * 0.55,
      topY
    );
    ctx.closePath();
    ctx.fill();

    // Bark ribs and a sliver of moon on the left edge.
    ctx.globalAlpha = reveal * 0.62;
    ctx.strokeStyle = 'rgba(8,11,8,0.8)';
    ctx.lineWidth = Math.max(0.7, H * 0.0022);
    for (let i = 0; i < 4; i += 1) {
      const t = 0.18 + i * 0.2;
      const x = lerp(topX, bottomX, t) + (i - 1.5) * H * 0.004;
      const y0 = lerp(topY, bottomY, t);
      ctx.beginPath();
      ctx.moveTo(x - H * 0.002, y0);
      ctx.lineTo(x + H * 0.004, y0 + H * 0.028);
      ctx.stroke();
    }
    ctx.globalAlpha = reveal * 0.58;
    ctx.strokeStyle = 'rgba(139,177,161,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(topX - topWidth * 0.66, topY + H * 0.02);
    ctx.bezierCurveTo(
      topX - topWidth,
      topY + H * 0.12,
      bottomX - bottomWidth * 0.85,
      bottomY - H * 0.07,
      bottomX - bottomWidth * 0.78,
      bottomY - H * 0.02
    );
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTreeBody(camera, growth, time) {
    if (!state.tree || !sprites.bough.cool) return;
    const bodyBranches = state.tree.bodyBranches;
    const items = [];

    for (const branch of bodyBranches) {
      const appear = clamp((growth - branch.t + 0.035) / 0.1);
      if (appear <= 0.01) continue;
      const p0 = branch.points[0];
      const p1 = branch.points[3];
      const rz0 = p0.x * camera.sin + p0.z * camera.cos;
      const rz1 = p1.x * camera.sin + p1.z * camera.cos;
      const zAvg = (rz0 + rz1) * 0.5;
      const persp0 = 1 + rz0 * 0.16;
      const persp1 = 1 + rz1 * 0.16;
      const x0 = camera.cx + (p0.x * camera.cos - p0.z * camera.sin + treeSway(camera, p0.y))
        * camera.xScale * camera.H * persp0;
      const y0 = camera.baseY - p0.y * camera.H * persp0 + rz0 * camera.H * 0.022;
      const x1 = camera.cx + (p1.x * camera.cos - p1.z * camera.sin + treeSway(camera, p1.y))
        * camera.xScale * camera.H * persp1;
      const y1 = camera.baseY - p1.y * camera.H * persp1 + rz1 * camera.H * 0.022;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const length = Math.hypot(dx, dy) * (branch.scale || 1);
      if (length < 1) continue;

      items.push({
        x: x0,
        y: y0,
        angle: Math.atan2(dy, dx) + Math.sin(time * 1.32 + branch.phase) * 0.022 * (0.35 + branch.t),
        length,
        appear,
        depth: zAvg,
        warm: branch.warm,
        variant: branch.variant,
        phase: branch.phase
      });
    }

    items.sort((a, b) => a.depth - b.depth);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const item of items) {
      const depthRatio = clamp((item.depth + 0.36) / 0.72);
      const unfold = 0.62 + smoothstep(0, 1, item.appear) * 0.38;
      const drawLength = item.length * unfold;
      const drawHeight = drawLength * 0.47;
      const spriteSet = sprites.bough[item.warm ? 'warm' : 'cool'];
      const sprite = spriteSet[item.variant % spriteSet.length] || spriteSet[0];
      const swayFlutter = 1 + Math.sin(time * 1.7 + item.phase) * 0.012;

      ctx.globalAlpha = clamp(0.5 + depthRatio * 0.48) * smoothstep(0, 0.65, item.appear);
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.angle);
      ctx.scale(swayFlutter, 1);
      ctx.drawImage(sprite, -drawLength * 0.026, -drawHeight * 0.56, drawLength, drawHeight);
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function buildMountainsLayer() {
    const { w, h, horizon } = state.layout;
    const margin = 44;
    const left = -margin;
    const top = Math.max(h * 0.42, horizon - h * 0.3);
    const width = w + margin * 2;
    const height = horizon - top + h * 0.085;
    const layer = makeCanvas(
      Math.max(2, Math.ceil(width * state.dpr)),
      Math.max(2, Math.ceil(height * state.dpr))
    );
    const g = layer.getContext('2d');
    if (!g) return;
    g.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const random = mulberry32(0xA4F12);
    const horizonLocal = horizon - top;

    // A cold sky wash behind the peaks.
    const skyGlow = g.createLinearGradient(0, 0, 0, height);
    skyGlow.addColorStop(0, 'rgba(18,42,57,0)');
    skyGlow.addColorStop(0.42, 'rgba(28,58,74,0.34)');
    skyGlow.addColorStop(0.78, 'rgba(16,37,49,0.58)');
    skyGlow.addColorStop(1, 'rgba(7,17,23,0.82)');
    g.fillStyle = skyGlow;
    g.fillRect(0, 0, width, height);

    function drawRange(config) {
      const {
        baseOffset, count, minHalf, maxHalf, minHeight, maxHeight,
        alpha, topColor, bottomColor, snowTop, snowBottom, depth
      } = config;
      const baseY = horizonLocal + baseOffset;
      const peaks = [];
      for (let i = 0; i < count; i += 1) {
        const fraction = (i + 0.28 + random() * 0.42) / count;
        peaks.push({
          x: margin + fraction * (w + margin),
          half: w * (minHalf + random() * (maxHalf - minHalf)),
          peak: h * (minHeight + random() * (maxHeight - minHeight)),
          lean: (random() - 0.5) * 0.2
        });
      }

      // Soft base ridge joins the separate peaks into a mountain range.
      g.globalAlpha = alpha * 0.66;
      const baseGradient = g.createLinearGradient(0, baseY - h * 0.05, 0, baseY + h * 0.07);
      baseGradient.addColorStop(0, topColor);
      baseGradient.addColorStop(1, bottomColor);
      g.fillStyle = baseGradient;
      g.beginPath();
      g.moveTo(0, horizonLocal + h * 0.06);
      for (let i = 0; i <= 12; i += 1) {
        const x = (width / 12) * i;
        const y = baseY - h * (0.018 + random() * 0.028);
        g.lineTo(x, y);
      }
      g.lineTo(width, height);
      g.lineTo(0, height);
      g.closePath();
      g.fill();

      for (const peak of peaks) {
        const x = peak.x + peak.lean * peak.half;
        const y = baseY - peak.peak;
        const half = peak.half;
        const depthAlpha = 0.7 + depth * 0.3;

        g.globalAlpha = alpha * depthAlpha;
        const face = g.createLinearGradient(x - half, y, x + half, baseY);
        face.addColorStop(0, topColor);
        face.addColorStop(0.56, bottomColor);
        face.addColorStop(1, bottomColor);
        g.fillStyle = face;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - half, baseY + h * 0.01);
        g.lineTo(x + half * 0.98, baseY + h * 0.01);
        g.closePath();
        g.fill();

        // Shadowed facet.
        g.globalAlpha = alpha * depthAlpha * 0.26;
        g.fillStyle = 'rgba(2,10,18,0.78)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + half * 0.98, baseY + h * 0.01);
        g.lineTo(x + half * 0.12, baseY + h * 0.01);
        g.closePath();
        g.fill();

        // Snow cap, kept within the peak's silhouette.
        g.globalAlpha = alpha * (0.68 + depth * 0.2);
        const cap = g.createLinearGradient(x, y, x, y + peak.peak * 0.48);
        cap.addColorStop(0, snowTop);
        cap.addColorStop(0.55, snowBottom);
        cap.addColorStop(1, 'rgba(150,190,204,0)');
        g.fillStyle = cap;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - half * 0.35, y + peak.peak * 0.31);
        g.lineTo(x - half * 0.15, y + peak.peak * 0.23);
        g.lineTo(x - half * 0.02, y + peak.peak * 0.35);
        g.lineTo(x + half * 0.13, y + peak.peak * 0.21);
        g.lineTo(x + half * 0.31, y + peak.peak * 0.34);
        g.closePath();
        g.fill();

        // A few snow streaks running down the faces.
        g.globalAlpha = alpha * depth * 0.18;
        g.strokeStyle = 'rgba(206,234,240,0.75)';
        g.lineWidth = 0.8;
        for (let streak = 0; streak < 3; streak += 1) {
          const sx = x - half * 0.36 + random() * half * 0.7;
          const sy = y + peak.peak * 0.22 + random() * peak.peak * 0.16;
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx + (random() - 0.5) * half * 0.18, sy + peak.peak * (0.16 + random() * 0.24));
          g.stroke();
        }
      }
    }

    drawRange({
      baseOffset: h * 0.042,
      count: 12,
      minHalf: 0.055,
      maxHalf: 0.125,
      minHeight: 0.075,
      maxHeight: 0.18,
      alpha: 0.58,
      topColor: 'rgba(44,78,105,0.9)',
      bottomColor: 'rgba(9,26,39,0.98)',
      snowTop: 'rgba(204,228,237,0.64)',
      snowBottom: 'rgba(111,156,176,0.3)',
      depth: 0.2
    });

    const mist = g.createLinearGradient(0, horizonLocal - h * 0.08, 0, horizonLocal + h * 0.06);
    mist.addColorStop(0, 'rgba(119,166,171,0)');
    mist.addColorStop(0.55, 'rgba(105,158,162,0.16)');
    mist.addColorStop(1, 'rgba(92,140,145,0)');
    g.fillStyle = mist;
    g.fillRect(0, horizonLocal - h * 0.08, width, h * 0.16);

    drawRange({
      baseOffset: h * 0.012,
      count: 9,
      minHalf: 0.065,
      maxHalf: 0.14,
      minHeight: 0.045,
      maxHeight: 0.12,
      alpha: 0.76,
      topColor: 'rgba(19,43,59,0.96)',
      bottomColor: 'rgba(4,14,21,1)',
      snowTop: 'rgba(157,199,212,0.42)',
      snowBottom: 'rgba(84,128,146,0.22)',
      depth: 0.85
    });

    g.globalAlpha = 1;
    state.mountainsLayer = { layer, left, top, width, height };
  }

  function buildGiftLayer() {
    const { w, baseY, treeH, cx } = state.layout;
    const width = Math.min(w * 0.86, treeH * 0.94);
    const height = treeH * 0.17;
    const bottom = baseY + treeH * 0.03;
    const top = bottom - height;
    const layer = makeCanvas(
      Math.max(2, Math.ceil(width * state.dpr)),
      Math.max(2, Math.ceil(height * state.dpr))
    );
    const g = layer.getContext('2d');
    if (!g) return;
    g.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const random = mulberry32(0x51F7);
    const glints = [];

    const palettes = [
      { front: ['#b3394d', '#7f2036'], side: '#521427', top: '#cf5b68', ribbon: '#f3d8a5' },
      { front: ['#276d55', '#153f33'], side: '#0d2e24', top: '#3f8b6b', ribbon: '#f1d49b' },
      { front: ['#3b5274', '#243853'], side: '#17263a', top: '#587398', ribbon: '#eddbb2' },
      { front: ['#a4783d', '#704b22'], side: '#4a3014', top: '#c59a58', ribbon: '#fff0c7' },
      { front: ['#744566', '#4a2942'], side: '#30182b', top: '#956287', ribbon: '#f2d59c' },
      { front: ['#8a6851', '#5f4636'], side: '#3f2c22', top: '#b08a71', ribbon: '#f7e6c5' }
    ];

    function drawGift(px, py, giftWidth, giftHeight, palette, tilt, seed) {
      const localRandom = mulberry32(seed);
      const depth = giftWidth * (0.15 + localRandom() * 0.07);
      const lift = giftHeight * 0.14;
      g.save();
      g.translate(px, py);
      g.rotate(tilt);

      // Contact shadow.
      g.globalAlpha = 0.38;
      g.fillStyle = 'rgba(1,5,5,0.8)';
      g.beginPath();
      g.ellipse(0, 2, giftWidth * 0.66, giftHeight * 0.11, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 1;

      // Right side.
      const sideGrad = g.createLinearGradient(
        giftWidth * 0.3,
        -giftHeight,
        giftWidth * 0.72,
        0
      );
      sideGrad.addColorStop(0, palette.side);
      sideGrad.addColorStop(1, 'rgba(4,10,10,0.84)');
      g.fillStyle = sideGrad;
      g.beginPath();
      g.moveTo(giftWidth * 0.5, -giftHeight);
      g.lineTo(giftWidth * 0.5 + depth, -giftHeight - lift);
      g.lineTo(giftWidth * 0.5 + depth, -lift);
      g.lineTo(giftWidth * 0.5, 0);
      g.closePath();
      g.fill();

      // Top.
      const topGrad = g.createLinearGradient(0, -giftHeight - lift, 0, -giftHeight);
      topGrad.addColorStop(0, palette.top);
      topGrad.addColorStop(1, palette.front[0]);
      g.fillStyle = topGrad;
      g.beginPath();
      g.moveTo(-giftWidth * 0.5, -giftHeight);
      g.lineTo(giftWidth * 0.5, -giftHeight);
      g.lineTo(giftWidth * 0.5 + depth, -giftHeight - lift);
      g.lineTo(-giftWidth * 0.5 + depth, -giftHeight - lift);
      g.closePath();
      g.fill();

      // Front.
      const frontGrad = g.createLinearGradient(0, -giftHeight, 0, 0);
      frontGrad.addColorStop(0, palette.front[0]);
      frontGrad.addColorStop(0.62, palette.front[1]);
      frontGrad.addColorStop(1, 'rgba(10,12,12,0.72)');
      g.fillStyle = frontGrad;
      g.beginPath();
      g.moveTo(-giftWidth * 0.5, -giftHeight);
      g.lineTo(giftWidth * 0.5, -giftHeight);
      g.lineTo(giftWidth * 0.5, 0);
      g.lineTo(-giftWidth * 0.5, 0);
      g.closePath();
      g.fill();

      // Front ribbon.
      g.fillStyle = palette.ribbon;
      g.globalAlpha = 0.37;
      for (let row = 1; row < 5; row++) {
        for (let col = 1; col < 7; col++) {
          const x = (col/7 - .5 + (row%2)*.042)*giftWidth;
          const y = -row*giftHeight/5;
          g.beginPath();
          g.moveTo(x,y-1.2);
          g.lineTo(x+.8,y);
          g.lineTo(x,y+1.2);
          g.lineTo(x-.8,y);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      const ribbonW = giftWidth * 0.16;
      const ribbonGrad = g.createLinearGradient(0, -giftHeight, 0, 0);
      ribbonGrad.addColorStop(0, palette.ribbon);
      ribbonGrad.addColorStop(0.55, palette.ribbon);
      ribbonGrad.addColorStop(1, 'rgba(123,92,45,0.9)');
      g.fillStyle = ribbonGrad;
      g.fillRect(-ribbonW / 2, -giftHeight, ribbonW, giftHeight);

      // Lid ribbon across the top.
      g.globalAlpha = 0.92;
      g.beginPath();
      g.moveTo(-giftWidth * 0.5 + depth * 0.12, -giftHeight - lift * 0.55);
      g.lineTo(giftWidth * 0.5 + depth * 0.18, -giftHeight - lift * 0.55);
      g.lineTo(giftWidth * 0.5 + depth, -giftHeight - lift);
      g.lineTo(-giftWidth * 0.5 + depth, -giftHeight - lift);
      g.closePath();
      g.fillStyle = palette.ribbon;
      g.fill();
      g.globalAlpha = 1;

      // Bow loops.
      const bowY = -giftHeight - lift - giftHeight * 0.04;
      g.save();
      g.translate(depth * 0.38, bowY);
      g.strokeStyle = palette.ribbon;
      g.lineWidth = Math.max(1.2, giftWidth * 0.045);
      g.fillStyle = palette.ribbon;
      for (const side of [-1, 1]) {
        const span = side * giftWidth;
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(span*.21,-giftHeight*.48,span*.42,-giftHeight*.12,0,0);
        g.stroke();
      }
      g.globalAlpha = 0.35;
      g.fillStyle = '#2b1d12';
      g.beginPath();
      g.arc(0, 0, Math.max(1.2, giftWidth * 0.045), 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.restore();

      // Highlights and snow dust.
      g.globalAlpha = 0.2;
      g.strokeStyle = 'rgba(255,244,217,0.9)';
      g.lineWidth = Math.max(0.6, giftWidth * 0.012);
      g.beginPath();
      g.moveTo(-giftWidth * 0.4, -giftHeight * 0.72);
      g.lineTo(-giftWidth * 0.4, -giftHeight * 0.17);
      g.stroke();
      g.globalAlpha = 0.22;
      g.strokeStyle = 'rgba(236,250,248,0.9)';
      for (let flake = 0; flake < 5; flake += 1) {
        const fx = -giftWidth * 0.48 + localRandom() * giftWidth * 0.95;
        const fy = -giftHeight - lift + localRandom() * giftHeight * 0.08;
        g.beginPath();
        g.arc(fx, fy, 0.7 + localRandom() * 1.1, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.restore();

      glints.push({
        x: px + depth * 0.38,
        y: py - giftHeight - lift + 1,
        phase: localRandom() * TAU,
        size: 1 + localRandom() * 2
      });
    }

    const backRow = [
      [0.14, 0.41, 0.89],
      [0.25, 0.43, 1.04],
      [0.48, 0.47, 0.64],
      [0.72, 0.44, 0.98],
      [0.86, 0.4, 0.70]
    ];
    const frontRow = [
      [0.08, 0.54, 0.65],
      [0.21, 0.61, 0.83],
      [0.32, 0.49, 0.53],
      [0.64, 0.52, 0.78],
      [0.77, 0.63, 0.67],
      [0.92, 0.47, 0.80]
    ];

    for (let i = 0; i < backRow.length; i += 1) {
      const [xf, yf, sf] = backRow[i];
      const giftWidth = width * 0.082 * sf;
      const giftHeight = giftWidth * (0.72 + random() * 0.1);
      drawGift(
        width * xf,
        height * yf + giftHeight,
        giftWidth,
        giftHeight,
        palettes[(i + 2) % palettes.length],
        (random() - 0.5) * 0.06,
        0xB01 + i
      );
    }

    for (let i = 0; i < frontRow.length; i += 1) {
      const [xf, yf, sf] = frontRow[i];
      const giftWidth = width * 0.105 * sf;
      const giftHeight = giftWidth * (0.73 + random() * 0.16);
      drawGift(
        width * xf,
        height * (yf + 0.26) + 2,
        giftWidth,
        giftHeight,
        palettes[i % palettes.length],
        (random() - 0.5) * 0.08,
        0xA01 + i
      );
    }

    state.giftLayer = {
      layer,
      left: cx - width / 2,
      top,
      width,
      height,
      glints
    };
  }

  function buildTreeBodyLayer() {
    if (!state.tree) return;
    const { cx, baseY, treeH, treeXScale } = state.layout;
    const halfWidth = Math.min(state.width * 0.48, treeH * 0.46 * treeXScale * 1.12 + treeH * 0.055);
    const left = cx - halfWidth;
    const right = cx + halfWidth;
    const top = baseY - treeH * 1.045;
    const bottom = baseY + treeH * 0.065;
    const cssWidth = right - left;
    const cssHeight = bottom - top;
    const layer = makeCanvas(
      Math.max(2, Math.ceil(cssWidth * state.dpr)),
      Math.max(2, Math.ceil(cssHeight * state.dpr))
    );
    const layerCtx = layer.getContext('2d');
    if (!layerCtx) return;
    const angle = 0.65;
    const camera = {
      cx,
      baseY,
      H: treeH,
      xScale: treeXScale,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      time: 0,
      frozen: true,
      pointerX: 0,
      pointerY: 0
    };
    const previous = ctx;
    ctx = layerCtx;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, -left * state.dpr, -top * state.dpr);
    try {
      drawTreeMass(camera, 1);
      drawTreeTrunk(camera, 1);
      drawTreeBody(camera, 1, 0);

      // Moon-kissed foliage: the light only touches pixels the tree already owns.
      ctx.globalCompositeOperation = 'source-atop';
      const coolRim = ctx.createRadialGradient(
        cx - treeH * 0.22,
        baseY - treeH * 0.55,
        0,
        cx - treeH * 0.22,
        baseY - treeH * 0.55,
        treeH * 0.46
      );
      coolRim.addColorStop(0, 'rgba(145,205,196,0.14)');
      coolRim.addColorStop(0.5, 'rgba(117,178,170,0.055)');
      coolRim.addColorStop(1, 'rgba(117,178,170,0)');
      ctx.fillStyle = coolRim;
      ctx.fillRect(left, top, cssWidth, cssHeight);

      const warmRim = ctx.createRadialGradient(
        cx + treeH * 0.22,
        baseY - treeH * 0.34,
        0,
        cx + treeH * 0.22,
        baseY - treeH * 0.34,
        treeH * 0.42
      );
      warmRim.addColorStop(0, 'rgba(218,166,169,0.12)');
      warmRim.addColorStop(0.5, 'rgba(184,133,143,0.045)');
      warmRim.addColorStop(1, 'rgba(184,133,143,0)');
      ctx.fillStyle = warmRim;
      ctx.fillRect(left, top, cssWidth, cssHeight);

      ctx.globalCompositeOperation = 'source-over';
    } finally {
      ctx = previous;
    }
    state.bodyLayer = {
      canvas: layer,
      left,
      top,
      width: cssWidth,
      height: cssHeight
    };
  }

  function drawTreeBodyLayer(camera, growth) {
    const layer = state.bodyLayer;
    if (!layer || growth <= 0.012) return;
    const revealY = Math.max(0, camera.baseY - Math.min(1.03, growth) * camera.H);
    const breath = camera.xScale / state.layout.treeXScale;
    const windShear = -treeSway(camera, 1) * camera.xScale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, revealY, state.width, state.height - revealY);
    ctx.clip();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.translate(camera.cx, camera.baseY);
    ctx.transform(1, 0, windShear, 1, 0, 0);
    ctx.scale(breath, 1);
    ctx.translate(-camera.cx, -camera.baseY);
    ctx.drawImage(layer.canvas, layer.left, layer.top, layer.width, layer.height);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawBranches(camera, growth) {
    if (!state.tree) return;
    const paths = [new Path2D(), new Path2D()];

    for (const branch of state.tree.branches) {
      if (growth < branch.t - 0.008) continue;
      const path = paths[branch.warm];
      let started = false;
      for (let i = 0; i < branch.points.length; i += 1) {
        const point = branch.points[i];
        const rx = point.x * camera.cos - point.z * camera.sin;
        const rz = point.x * camera.sin + point.z * camera.cos;
        const perspective = 1 + rz * 0.16;
        const sx = camera.cx + (rx + treeSway(camera, point.y)) * camera.xScale * camera.H * perspective;
        const sy = camera.baseY - point.y * camera.H * perspective + rz * camera.H * 0.022;
        if (!started) {
          path.moveTo(sx, sy);
          started = true;
        } else {
          path.lineTo(sx, sy);
        }
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(169,222,226,0.018)';
    ctx.lineWidth = 3.2;
    ctx.stroke(paths[0]);
    ctx.strokeStyle = 'rgba(210,246,247,0.07)';
    ctx.lineWidth = 0.54;
    ctx.stroke(paths[0]);

    ctx.strokeStyle = 'rgba(249,190,208,0.016)';
    ctx.lineWidth = 3.2;
    ctx.stroke(paths[1]);
    ctx.strokeStyle = 'rgba(255,218,230,0.066)';
    ctx.lineWidth = 0.5;
    ctx.stroke(paths[1]);

    ctx.restore();
  }

  function drawTreePoints(camera, growth, time) {
    if (!state.tree) return;
    const points = state.tree.points;
    const scale = clamp(camera.H / 580, 0.72, 1.55);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const waveCycle = (time % 8.8) / 8.8;
    let waveEnvelope = 0;
    let waveCenter = 0;
    if (waveCycle < 0.32) {
      const progress = waveCycle / 0.32;
      waveCenter = progress * 1.06;
      waveEnvelope = Math.sin(progress * Math.PI);
    }

    for (let i = 0; i < points.length; i += 1) {
      const point = points[i];
      const appear = clamp((growth - point.t) / 0.052);
      if (appear <= 0.01) continue;

      const rx = point.x * camera.cos - point.z * camera.sin;
      const rz = point.x * camera.sin + point.z * camera.cos;
      const flutter = Math.sin(time * 2.1 + point.phase) * 0.0007 * point.t;
      const sway = treeSway(camera, point.y) + flutter;
      const perspective = 1 + rz * 0.16;
      const sx = camera.cx + (rx + sway) * camera.xScale * camera.H * perspective;
      const sy = camera.baseY - point.y * camera.H * perspective + rz * camera.H * 0.022;
      const depth = clamp(0.57 + (rz + 0.38) / 0.76 * 0.43, 0.48, 1.1);
      const twinkle = 0.68 + 0.32 * Math.sin(time * point.speed + point.phase);
      const glint = Math.pow(Math.max(0, Math.sin(time * (0.55 + point.speed * 0.42) + point.phase * 1.7)), 7);
      const waveBoost = waveEnvelope > 0.01
        ? Math.exp(-Math.pow((point.t - waveCenter) / 0.075, 2)) * waveEnvelope * 0.72
        : 0;
      const lowerLift = 1 + Math.pow(1 - clamp(point.t), 2) * 0.22;
      const alpha = clamp(
        point.alpha * depth * appear * twinkle * (0.88 + glint * 0.58) * lowerLift * (1 + waveBoost),
        0,
        0.995
      );
      if (alpha < 0.008) continue;

      const size = point.size * (0.8 + depth * 0.54) * scale
        * (0.92 + glint * 0.34)
        * (1 + (1 - clamp(point.t)) * 0.05)
        * (1 + waveBoost * 0.42);
      const glowSize = size * 5.45;
      const sprite = sprites.glow[point.color] || sprites.glow.silver;

      ctx.globalAlpha = alpha;
      drawSprite(sprite, sx, sy, glowSize, glowSize);

      if (point.flare || glint > 0.9 || waveBoost > 0.45) {
        ctx.globalAlpha = alpha * (0.24 + glint * 0.24 + Math.min(0.18, waveBoost * 0.26));
        drawSprite(sprites.flare[point.color] || sprites.flare.silver, sx, sy, glowSize * 1.85, glowSize * 1.85);
      }
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawGarland(camera, growth, time) {
    if (!state.tree) return;
    const points = state.tree.garland;
    const path = new Path2D();
    let started = false;

    for (const point of points) {
      if (growth < point.t - 0.01) continue;
      const rx = point.x * camera.cos - point.z * camera.sin;
      const rz = point.x * camera.sin + point.z * camera.cos;
      const perspective = 1 + rz * 0.16;
      const sx = camera.cx + (rx + treeSway(camera, point.y)) * camera.xScale * camera.H * perspective;
      const sy = camera.baseY - point.y * camera.H * perspective + rz * camera.H * 0.022;
      if (!started) {
        path.moveTo(sx, sy);
        started = true;
      } else {
        path.lineTo(sx, sy);
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(241,204,137,0.04)';
    ctx.lineWidth = 3.2;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgba(255,224,161,0.22)';
    ctx.lineWidth = 0.6;
    ctx.stroke(path);

    const scale = clamp(camera.H / 580, 0.72, 1.55);
    for (const bulb of state.tree.garlandBulbs) {
      const appear = clamp((growth - bulb.t) / 0.07);
      if (appear <= 0) continue;
      const rx = bulb.x * camera.cos - bulb.z * camera.sin;
      const rz = bulb.x * camera.sin + bulb.z * camera.cos;
      const perspective = 1 + rz * 0.16;
      const sx = camera.cx + (rx + treeSway(camera, bulb.y)) * camera.xScale * camera.H * perspective;
      const sy = camera.baseY - bulb.y * camera.H * perspective + rz * camera.H * 0.022;
      const depth = clamp(0.55 + (rz + 0.38) / 0.76 * 0.45, 0.45, 1.1);
      const pulse = 0.7 + 0.3 * Math.sin(time * bulb.speed + bulb.phase);
      const chase = Math.pow(0.5 + 0.5 * Math.sin(time * 1.55 - bulb.t * 16.5 + bulb.phase * 0.2), 3);
      const glowSize = bulb.size * 5.6 * scale * (0.8 + pulse * 0.35) * (1 + chase * 0.18);
      ctx.globalAlpha = bulb.alpha * appear * depth * pulse * (0.78 + chase * 0.5);
      drawSprite(sprites.glow[bulb.color] || sprites.glow.gold, sx, sy, glowSize, glowSize);
      ctx.globalAlpha = bulb.alpha * appear * depth * 0.52 * (0.8 + chase * 0.5);
      drawSprite(sprites.flare[bulb.color] || sprites.flare.gold, sx, sy, glowSize * 1.3, glowSize * 1.3);
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawOrnaments(camera, growth, time) {
    if (!state.tree) return;
    const scale = clamp(camera.H / 580, 0.72, 1.55);
    for (const ornament of state.tree.ornaments) {
      const appear = clamp((growth - ornament.t) / 0.1);
      if (appear <= 0) continue;
      const rx = ornament.x * camera.cos - ornament.z * camera.sin;
      const rz = ornament.x * camera.sin + ornament.z * camera.cos;
      const perspective = 1 + rz * 0.16;
      const swing = Math.sin(time * 0.92 + ornament.phase) * 0.0022 * (0.35 + ornament.t);
      const swingPx = swing * camera.xScale * camera.H;
      const sx = camera.cx + (rx + treeSway(camera, ornament.y) + swing)
        * camera.xScale * camera.H * perspective;
      const sy = camera.baseY - ornament.y * camera.H * perspective + rz * camera.H * 0.022;
      const depth = clamp(0.55 + (rz + 0.38) / 0.76 * 0.45, 0.45, 1.08);
      const pulse = 0.68 + 0.32 * Math.sin(time * ornament.speed + ornament.phase);
      const size = ornament.size * camera.H * 0.03 * scale * (0.94 + pulse * 0.08);
      const baubleSize = size * 2.35;
      const sprite = sprites.bauble[ornament.color] || sprites.bauble.gold;
      const glowSprite = sprites.glow[ornament.color] || sprites.glow.gold;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = appear * depth * (0.14 + pulse * 0.12);
      drawSprite(glowSprite, sx, sy, baubleSize * 1.9, baubleSize * 1.9);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      // A fine hanging thread makes the ornament feel attached to the bough.
      ctx.globalAlpha = appear * depth * 0.3;
      ctx.strokeStyle = 'rgba(209,220,205,0.5)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(sx + swingPx * 0.3, sy - baubleSize * 0.76);
      ctx.quadraticCurveTo(
        sx + swingPx * 0.15,
        sy - baubleSize * 0.63,
        sx,
        sy - baubleSize * 0.44
      );
      ctx.stroke();

      ctx.globalAlpha = appear * depth * 0.95;
      drawSprite(sprite, sx, sy - baubleSize * 0.02, baubleSize, baubleSize);

      ctx.globalAlpha = appear * depth * (0.22 + pulse * 0.2);
      ctx.fillStyle = 'rgba(255,252,243,0.8)';
      ctx.beginPath();
      ctx.arc(sx - baubleSize * 0.105, sy - baubleSize * 0.15, Math.max(0.55, baubleSize * 0.035), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawStarTopper(camera, growth, time) {
    const starT = 0.975;
    const reveal = smoothstep(0.84, 0.955, growth);
    if (reveal <= 0.001) return;

    const rx = 0;
    const rz = 0;
    const perspective = 1;
    const sx = camera.cx + treeSway(camera, starT) * camera.H * camera.xScale;
    const sy = camera.baseY - starT * camera.H * perspective + Math.sin(time * 0.8) * 1.8;
    const pulse = 0.85 + Math.sin(time * 1.25) * 0.12;
    const scale = clamp(camera.H / 580, 0.72, 1.5);
    const outer = clamp(camera.H * 0.04, 10, 28) * scale * (0.92 + pulse * 0.12);
    const inner = outer * 0.43;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Long, soft atmospheric rays.
    ctx.globalAlpha = 0.36 * reveal * pulse;
    const vertical = ctx.createLinearGradient(sx, sy - outer * 7, sx, sy + outer * 4.8);
    vertical.addColorStop(0, 'rgba(247,223,180,0)');
    vertical.addColorStop(0.3, 'rgba(247,223,180,0.12)');
    vertical.addColorStop(0.48, 'rgba(255,244,215,0.6)');
    vertical.addColorStop(0.52, 'rgba(255,246,220,0.7)');
    vertical.addColorStop(0.7, 'rgba(247,223,180,0.12)');
    vertical.addColorStop(1, 'rgba(247,223,180,0)');
    ctx.strokeStyle = vertical;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(sx, sy - outer * 7);
    ctx.lineTo(sx, sy + outer * 4.8);
    ctx.stroke();

    const horizontal = ctx.createLinearGradient(sx - outer * 7, sy, sx + outer * 7, sy);
    horizontal.addColorStop(0, 'rgba(247,223,180,0)');
    horizontal.addColorStop(0.35, 'rgba(247,223,180,0.12)');
    horizontal.addColorStop(0.48, 'rgba(255,246,220,0.55)');
    horizontal.addColorStop(0.52, 'rgba(255,246,220,0.65)');
    horizontal.addColorStop(0.65, 'rgba(247,223,180,0.12)');
    horizontal.addColorStop(1, 'rgba(247,223,180,0)');
    ctx.strokeStyle = horizontal;
    ctx.beginPath();
    ctx.moveTo(sx - outer * 7, sy);
    ctx.lineTo(sx + outer * 7, sy);
    ctx.stroke();

    // Glow bloom.
    ctx.globalAlpha = 0.64 * reveal;
    drawSprite(sprites.glow.gold, sx, sy, outer * 13, outer * 13);

    // Four-point sparkle, slightly rotated.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.055);
    ctx.globalAlpha = 0.58 * reveal;
    drawSprite(sprites.flare.gold, 0, 0, outer * 10, outer * 10);
    ctx.restore();

    // A visible golden star silhouette around the hot center.
    ctx.globalAlpha = 0.55 * reveal;
    ctx.fillStyle = 'rgba(250,196,106,0.34)';
    starPath(sx, sy, outer * 1.26, inner * 1.18, -Math.PI / 2);
    ctx.fill();

    // The star itself.
    ctx.globalAlpha = reveal;
    const starGradient = ctx.createRadialGradient(
      sx - outer * 0.22,
      sy - outer * 0.3,
      0,
      sx,
      sy,
      outer * 1.6
    );
    starGradient.addColorStop(0, 'rgba(255,255,252,1)');
    starGradient.addColorStop(0.27, 'rgba(255,248,225,0.99)');
    starGradient.addColorStop(0.62, 'rgba(250,206,127,0.92)');
    starGradient.addColorStop(1, 'rgba(223,158,72,0.2)');
    ctx.fillStyle = starGradient;
    starPath(sx, sy, outer, inner, -Math.PI / 2);
    ctx.fill();

    ctx.globalAlpha = 0.94 * reveal;
    ctx.strokeStyle = 'rgba(255,239,194,0.9)';
    ctx.lineWidth = 0.85;
    starPath(sx, sy, outer * 0.98, inner * 0.92, -Math.PI / 2);
    ctx.stroke();

    ctx.restore();
    ctx.globalAlpha = 1;
    return { x: sx, y: sy };
  }

  function starPath(cx, cy, outer, inner, rotation) {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = rotation + (i * Math.PI) / 5;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawCameos(time, growth) {
    if (!sprites.cameo || !sprites.cameo.length) return;
    const reveal = smoothstep(0.32, 0.72, growth);
    if (reveal <= 0.001) return;
    const { w, cx, baseY, treeH } = state.layout;
    const spread = Math.min(w * 0.31, treeH * 0.72);
    const size = clamp(treeH * 0.105, 42, 72);
    const specs = [
      { kind: 0, x: cx - spread, y: baseY - treeH * 0.55, phase: 0.7, tilt: -0.045 },
      { kind: 1, x: cx + spread, y: baseY - treeH * 0.65, phase: 2.3, tilt: 0.035 },
      { kind: 2, x: cx + spread * 0.82, y: baseY - treeH * 0.34, phase: 4.1, tilt: -0.032 }
    ];

    ctx.save();
    for (const spec of specs) {
      const bob = Math.sin(time * 0.72 + spec.phase) * 4.5;
      const side = Math.sin(time * 0.46 + spec.phase * 1.7) * 2.2;
      const rot = spec.tilt + Math.sin(time * 0.55 + spec.phase) * 0.035;
      const x = spec.x + side;
      const y = spec.y + bob;
      const frameAlpha = reveal * (0.82 + Math.sin(time * 0.8 + spec.phase) * 0.06);

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = frameAlpha * 0.23;
      drawSprite(
        spec.kind === 0 ? sprites.glow.ice : (spec.kind === 1 ? sprites.glow.gold : sprites.glow.rose),
        x,
        y,
        size * 1.9,
        size * 1.9
      );

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = frameAlpha;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(sprites.cameo[spec.kind], -size / 2, -size / 2, size, size);
      ctx.restore();

      const glint = Math.pow(0.5 + 0.5 * Math.sin(time * 1.1 + spec.phase * 2.4), 4);
      if (glint > 0.18) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = frameAlpha * glint * 0.55;
        drawSprite(sprites.flare.gold, x + size * 0.22, y - size * 0.24, size * 0.4, size * 0.4);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawTree(time, growth) {
    const camera = getTreeCamera(time);
    drawTreeHalo(growth, time);
    const rendered = state.fir && state.fir.draw(time, growth, state.pointer.x, state.studio?.charms);
    state.firVisible = Boolean(rendered);
    let starPosition;
    if (rendered) {
      const reveal = smoothstep(.85,.98,growth);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = reveal*(.63+.08*Math.sin(time*1.1));
      const x = camera.cx+.0036*camera.H*Math.sin(time*.65+2.15);
      const y = camera.baseY-.975*camera.H;
      starPosition = { x, y };
      drawSprite(sprites.glow.gold,x,y,camera.H*.38);
      drawSprite(sprites.flare.gold,x,y,camera.H*.21);
      ctx.restore();
    }
    if (!rendered) {
      if (!state.tree) {
        state.tree = buildTreeData();
        buildTreeBodyLayer();
      }
      drawTreeBodyLayer(camera, growth);
      drawBranches(camera, growth);
      drawOrnaments(camera, growth, time);
      drawTreePoints(camera, growth, time);
      drawGarland(camera, growth, time);
      starPosition = drawStarTopper(camera, growth, time);
    }

    if (!state.starBurst && growth > 0.84 && !reduceMotion && !stillMode) {
      state.starBurst = true;
      const x = starPosition ? starPosition.x : camera.cx;
      const y = starPosition ? starPosition.y : camera.baseY - camera.H * 0.975;
      spawnSparkBurst(x, y, 42, true);
      audio.celebrate();
    }
    return starPosition;
  }

  function ornamentView() {
    const { cx, baseY, treeH, treeXScale } = state.layout;
    const time = state.elapsed + .001;
    const camera = getTreeCamera(time);
    const yaw = state.firVisible ? state.fir.yawAt(time,state.pointer.x) : Math.atan2(camera.sin,camera.cos);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    return {
      tips() {
        if (state.firVisible) return state.fir.hangers;
        return (state.tree?.branches || []).map(branch => {
          const tip = branch.points.at(-1);
          return [tip.x,tip.y,tip.z];
        });
      },
      project([x,y,z]) {
        const rx = x*cos-z*sin, depth = x*sin+z*cos;
        if (state.firVisible) {
          const scale = treeH/(1-depth*.23);
          const sway = .0036*y*y*Math.sin(time*.65+y*2.2);
          return {
            x: cx+(rx+sway)*scale*treeXScale,
            y: baseY-treeH*.5-(y-.5-depth*.16)*scale,
            depth, scale
          };
        }
        const scale = treeH*(1+depth*.16);
        return {
          x: cx+(rx+treeSway(camera,y))*scale*camera.xScale,
          y: baseY-y*scale+depth*treeH*.022,
          depth, scale
        };
      }
    };
  }

  function drawMotes(time) {
    if (!state.layout || !state.motes.length) return;
    const { cx, baseY, treeH } = state.layout;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mote of state.motes) {
      const x = cx + (mote.x + Math.sin(time * mote.swaySpeed + mote.phase) * mote.sway) * treeH;
      const y = baseY - mote.y * treeH;
      const twinkle = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(time * 0.4 + mote.phase), 2);
      ctx.globalAlpha = mote.alpha * twinkle;
      drawSprite(sprites.glow[mote.color] || sprites.glow.gold, x, y, mote.size * 7, mote.size * 7);
    }
    ctx.restore();
  }

  /* -------------------------------------------------------------------------
     Weather + interactive particles
     ------------------------------------------------------------------------- */

  function updateEnvironment(dt, time) {
    if (state.reduced) return;
    const { w, h } = state.layout;

    for (const flake of state.snow) {
      flake.y += flake.speed * dt * (0.7 + flake.depth * 0.6);
      flake.x += (
        Math.sin(time * flake.swaySpeed + flake.phase) * flake.sway
        + 0.0008 + flake.depth * 0.0009
      ) * dt;
      if (flake.y > 1.045) {
        flake.y = -0.04;
        flake.x = Math.random();
      }
      if (flake.x > 1.035) flake.x = -0.03;
      if (flake.x < -0.035) flake.x = 1.03;
    }

    for (const mote of state.motes) {
      mote.y += mote.speed * dt;
      if (mote.y > 1.15) {
        mote.y = -0.03;
        mote.x = (Math.random() - 0.5) * 1.08;
      }
    }

    for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
      const spark = state.sparks[i];
      spark.life -= dt;
      if (spark.life <= 0) {
        state.sparks.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= 0.985;
      spark.vy = spark.vy * 0.985 + spark.gravity * dt;
      spark.phase += dt * spark.twinkleSpeed;
    }

    for (let i = state.meteors.length - 1; i >= 0; i -= 1) {
      state.meteors[i].age += dt;
      if (state.meteors[i].age > state.meteors[i].life) state.meteors.splice(i, 1);
    }
  }

  function spawnSparkBurst(x, y, count, celestial = false) {
    if (state.reduced) return;
    const colors = celestial ? ['gold', 'rose', 'silver', 'ice'] : ['silver', 'ice', 'rose', 'gold'];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * TAU;
      const speed = celestial ? 22 + Math.random() * 95 : 18 + Math.random() * 75;
      state.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (celestial ? 20 : 4),
        gravity: celestial ? 9 : 18,
        life: 0.9 + Math.random() * 1.6,
        maxLife: 2.5,
        size: 0.45 + Math.random() * 1.35,
        alpha: 0.35 + Math.random() * 0.55,
        color: colors[Math.floor(Math.random() * colors.length)],
        phase: Math.random() * TAU,
        twinkleSpeed: 3 + Math.random() * 8,
        flare: Math.random() > 0.78
      });
    }
  }

  function drawSparks() {
    if (!state.sparks.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const spark of state.sparks) {
      const lifeRatio = clamp(spark.life / spark.maxLife);
      const alpha = spark.alpha * Math.min(1, spark.life * 1.8) * (0.7 + 0.3 * Math.sin(spark.phase));
      ctx.globalAlpha = alpha;
      const size = spark.size * (0.6 + lifeRatio * 0.9);
      drawSprite(sprites.glow[spark.color] || sprites.glow.gold, spark.x, spark.y, size * 6, size * 6);
      if (spark.flare) {
        ctx.globalAlpha = alpha * 0.5;
        drawSprite(sprites.flare[spark.color] || sprites.flare.gold, spark.x, spark.y, size * 10, size * 10);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawSnow(time) {
    const { w, h } = state.layout;
    const px = state.pointer.x;
    const py = state.pointer.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const flake of state.snow) {
      const x = flake.x * w + px * flake.depth * 14;
      const y = flake.y * h + py * flake.depth * 6;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 0.8 + flake.phase);
      const alpha = flake.alpha * twinkle;
      const size = flake.radius;

      if (flake.bokeh) {
        const tintSprite = sprites.glow[flake.tint] || sprites.snow;
        ctx.globalAlpha = alpha * 0.2;
        drawSprite(tintSprite, x, y, size * 23, size * 23);
        ctx.globalAlpha = alpha * 0.18;
        drawSprite(sprites.snow, x, y, Math.max(2.4, size * 4.2), Math.max(2.4, size * 4.2));
        continue;
      }

      ctx.globalAlpha = alpha;
      drawSprite(sprites.snow, x, y, Math.max(2.2, size * 5.1), Math.max(2.2, size * 5.1));

      if (flake.crystal) {
        ctx.globalAlpha = alpha * 0.62;
        drawSprite(sprites.crystal, x, y, size * 9.5, size * 9.5);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* -------------------------------------------------------------------------
     Frame composition
     ------------------------------------------------------------------------- */

  function drawFrame(now, elapsedOverride, dt) {
    if (!state.layout) return;

    const elapsed = elapsedOverride ?? Math.max(0, (now - state.startTime) / 1000);
    const time = Math.max(0, elapsed + 0.001);
    const growth = elapsedOverride != null
      ? 1
      : (elapsed < TIMING.tree / 1000
        ? 0
        : easeInOutCubic(clamp((elapsed - TIMING.tree / 1000) / ((TIMING.treeEnd - TIMING.tree) / 1000))));
    state.elapsed = elapsed;
    state.growth = growth;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    drawSky(time);
    drawStars(time);
    drawMeteors(time);
    drawBackgroundGround(time);

    if (state.fir && state.fir.surface.hidden !== (growth === 0)) {
      state.fir.surface.hidden = growth === 0;
    }
    const topper = growth > 0 ? drawTree(time, growth) : null;

    const background = ctx;
    if (state.foreground) {
      ctx = state.foreground;
      ctx.clearRect(0, 0, state.width, state.height);
    }
    state.studio?.frame(performance.now(),ctx,!state.firVisible);
    if (topper && state.lastClassFinal) state.figures.draw(ctx,time,topper);
    drawCameos(time, growth);
    drawMotes(time);
    drawForeground(time);
    drawGifts(growth, time);
    drawGroundGlints(time);
    drawSnow(time);
    drawSparks();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx = background;
  }

  /* -------------------------------------------------------------------------
     Page timeline
     ------------------------------------------------------------------------- */

  function syncPageClasses(elapsedMs) {
    if (elapsedMs >= 20) body.classList.add('is-lit');
    if (elapsedMs >= TIMING.lift && !state.lastClassTree) {
      body.classList.add('is-tree');
      state.lastClassTree = true;
    }
    if (elapsedMs >= TIMING.final && !state.lastClassFinal) {
      body.classList.add('is-final');
      state.lastClassFinal = true;
    }
  }

  function updatePointer(dt) {
    const smoothing = 1 - Math.exp(-Math.min(dt, 0.05) * 2.7);
    state.pointer.x = lerp(state.pointer.x, state.pointer.tx, smoothing);
    state.pointer.y = lerp(state.pointer.y, state.pointer.ty, smoothing);
  }

  function animationFrame(now) {
    const elapsedMs = now - state.startTime;
    const elapsed = elapsedMs / 1000;
    const dt = Math.min(0.05, Math.max(0, (now - state.lastFrame) / 1000 || 0));
    state.lastFrame = now;

    syncPageClasses(elapsedMs);
    updatePointer(dt);
    updateEnvironment(dt, elapsed);
    drawFrame(now, null, dt);

    if (!state.reduced) requestAnimationFrame(animationFrame);
  }

  function startStaticPresentation() {
    body.classList.add('is-lit', 'is-tree', 'is-final');
    state.lastClassTree = true;
    state.lastClassFinal = true;
    state.elapsed = Math.max(TIMING.final / 1000, jumpSeconds);
    state.growth = 1;
    updateEnvironment(0, state.elapsed);
    drawFrame(performance.now(), state.elapsed, 1 / 60);
  }

  /* -------------------------------------------------------------------------
     Audio: a deliberately quiet music-box ambience
     ------------------------------------------------------------------------- */

  const audio = (() => {
    let context = null;
    let master = null;
    let bus = null;
    let compressor = null;
    let padTimer = null;
    let chimeTimer = null;
    let on = false;
    let padStep = 0;
    let chimeStep = 0;
    let initialized = false;
    let lastError = null;

    const chords = [
      [130.81, 196.00, 329.63, 392.00],
      [110.00, 174.61, 261.63, 329.63],
      [87.31, 130.81, 220.00, 329.63],
      [98.00, 146.83, 246.94, 349.23]
    ];
    const melody = [659.25, 783.99, 880.00, 783.99, 659.25, 523.25, 587.33, 659.25, 523.25, 440.00, 523.25, 659.25];

    function initialize() {
      if (initialized) return true;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) {
        lastError = 'AudioContext unavailable';
        return false;
      }
      try {
        context = new AudioCtor();
        compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -26;
        compressor.knee.value = 24;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.03;
        compressor.release.value = 0.4;

        master = context.createGain();
        master.gain.value = 0;

        bus = context.createGain();
        bus.gain.value = 0.9;

        const delay = context.createDelay(1.8);
        delay.delayTime.value = 0.46;
        const feedback = context.createGain();
        feedback.gain.value = 0.28;
        const wet = context.createGain();
        wet.gain.value = 0.3;

        bus.connect(compressor);
        bus.connect(delay);
        delay.connect(feedback);
        feedback.connect(delay);
        delay.connect(wet);
        wet.connect(compressor);
        compressor.connect(master);
        master.connect(context.destination);
        initialized = true;
        return true;
      } catch (error) {
        lastError = error;
        return false;
      }
    }

    function chimeAt(frequency, offset = 0, amount = 0.032, length = 3.4) {
      if (!context || !on) return;
      const start = context.currentTime + 0.04 + offset;
      const gain = context.createGain();
      const body = context.createOscillator();
      const shimmer = context.createOscillator();
      const bodyGain = context.createGain();
      const shimmerGain = context.createGain();

      body.type = 'sine';
      body.frequency.setValueAtTime(frequency, start);
      body.frequency.exponentialRampToValueAtTime(frequency * 0.997, start + length);
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(frequency * 2.004, start);

      bodyGain.gain.setValueAtTime(0.0001, start);
      bodyGain.gain.exponentialRampToValueAtTime(amount, start + 0.018);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + length);

      shimmerGain.gain.setValueAtTime(0.0001, start);
      shimmerGain.gain.exponentialRampToValueAtTime(amount * 0.24, start + 0.014);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + length * 0.7);

      body.connect(bodyGain);
      shimmer.connect(shimmerGain);
      bodyGain.connect(bus);
      shimmerGain.connect(bus);

      body.start(start);
      shimmer.start(start);
      body.stop(start + length + 0.1);
      shimmer.stop(start + length + 0.1);
    }

    function schedulePad() {
      if (!on || !context) return;
      const now = context.currentTime + 0.05;
      const chord = chords[padStep % chords.length];
      padStep += 1;

      chord.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const filter = context.createBiquadFilter();
        oscillator.type = index === 0 ? 'sine' : 'triangle';
        oscillator.frequency.setValueAtTime(frequency, now);
        oscillator.detune.setValueAtTime((Math.random() - 0.5) * 6, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(980 - index * 120, now);
        filter.Q.setValueAtTime(0.25, now);
        const level = 0.016 / (index * 0.65 + 1);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(level, now + 3.4);
        gain.gain.setValueAtTime(level, now + 5.4);
        gain.gain.linearRampToValueAtTime(0.0001, now + 8.2);
        oscillator.connect(filter);
        filter.connect(gain);
        gain.connect(bus);
        oscillator.start(now);
        oscillator.stop(now + 8.5);
      });
    }

    function scheduleChime() {
      if (!on) return;
      if (chimeStep % 6 !== 3) {
        const frequency = melody[chimeStep % melody.length];
        chimeAt(frequency, 0, 0.026, 3.2);
        if (chimeStep % 4 === 0) chimeAt(frequency * 1.5, 0.35, 0.011, 3.8);
      }
      chimeStep += 1;
      chimeTimer = window.setTimeout(scheduleChime, 1700 + (chimeStep % 3) * 380);
    }

    function startTimers() {
      schedulePad();
      scheduleChime();
      padTimer = window.setInterval(schedulePad, 8100);
    }

    function stopTimers() {
      if (padTimer) window.clearInterval(padTimer);
      if (chimeTimer) window.clearTimeout(chimeTimer);
      padTimer = null;
      chimeTimer = null;
    }

    async function toggle() {
      if (!initialized && !initialize()) return false;
      if (!on) {
        try {
          await context.resume();
        } catch (error) {
          lastError = error;
        }
        on = true;
        const now = context.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
        master.gain.linearRampToValueAtTime(0.72, now + 1.1);
        startTimers();
      } else {
        on = false;
        const now = context.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value, now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.85);
        stopTimers();
      }
      return on;
    }

    function celebrate() {
      if (!context || !on) return;
      [1046.5, 1318.51, 1567.98, 2093.00].forEach((frequency, index) => {
        chimeAt(frequency, index * 0.16, 0.023, 4.4);
      });
    }

    return {
      toggle,
      celebrate,
      starNote(frequency) { chimeAt(frequency, 0, .023, 2.1); },
      get on() { return on; },
      get supported() {
        return Boolean(window.AudioContext || window.webkitAudioContext);
      },
      get error() { return lastError; }
    };
  })();

  function updateSoundUI() {
    const button = document.getElementById('sound');
    if (!button) return;
    button.setAttribute('aria-pressed', String(audio.on));
    button.setAttribute('aria-label', audio.on ? '关闭背景音乐' : '开启背景音乐');
    button.dataset.tip = audio.on ? '关闭音乐' : '开启音乐';
  }

  /* -------------------------------------------------------------------------
     Events
     ------------------------------------------------------------------------- */

  function setupEvents() {
    window.addEventListener('resize', () => {
      if (state.resizeRaf) cancelAnimationFrame(state.resizeRaf);
      state.resizeRaf = requestAnimationFrame(() => {
        state.resizeRaf = 0;
        resize();
        if (state.reduced) startStaticPresentation();
      });
    });

    window.addEventListener('pointermove', (event) => {
      state.pointer.tx = (event.clientX / Math.max(1, state.width) - 0.5) * 2;
      state.pointer.ty = (event.clientY / Math.max(1, state.height) - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('pointerleave', () => {
      state.pointer.tx = 0;
      state.pointer.ty = 0;
    }, { passive: true });

    window.addEventListener('pointerdown', (event) => {
      const target = event.target;
      if (state.studio?.active || (target instanceof Element && target.closest('button, a'))) return;
      spawnSparkBurst(event.clientX, event.clientY, 18, false);
    }, { passive: true });

    const replay = document.getElementById('replay');
    if (replay) replay.addEventListener('click', () => window.location.reload());

    const sound = document.getElementById('sound');
    if (sound) {
      if (!audio.supported) {
        sound.disabled = true;
        sound.setAttribute('aria-label', '当前浏览器不支持音频');
        sound.dataset.tip = '不支持音频';
      } else {
        sound.addEventListener('click', async () => {
          try {
            await audio.toggle();
          } catch (error) {
            // Audio is a bonus, never a blocker for the scene.
            console.warn('Audio could not start', error);
          }
          updateSoundUI();
        });
      }
    }

    const fullscreen = document.getElementById('fullscreen');
    if (!document.documentElement.requestFullscreen) {
      if (fullscreen) {
        fullscreen.disabled = true;
        fullscreen.setAttribute('aria-label', '当前浏览器不支持全屏');
        fullscreen.dataset.tip = '不支持全屏';
      }
    } else if (fullscreen) {
      fullscreen.addEventListener('click', async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen();
        } catch (error) {
          // If a browser blocks fullscreen, leave the experience untouched.
        }
      });
      document.addEventListener('fullscreenchange', () => {
        const active = Boolean(document.fullscreenElement);
        body.classList.toggle('is-fullscreen', active);
        fullscreen.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
        fullscreen.dataset.tip = active ? '退出全屏' : '全屏';
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'r' || event.key === 'R') window.location.reload();
      if (event.key === 'm' || event.key === 'M') {
        const button = document.getElementById('sound');
        if (button && !button.disabled) button.click();
      }
      if (event.key === 'f' || event.key === 'F') {
        const button = document.getElementById('fullscreen');
        if (button && !button.disabled) button.click();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        state.pointer.tx = 0;
        state.pointer.ty = 0;
      } else {
        state.lastFrame = performance.now();
      }
    });
  }

  /* -------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------- */

  function splitWish() {
    const element = document.querySelector('.wish-cn');
    if (!element) return;
    const text = element.textContent.trim();
    element.textContent = '';
    Array.from(text).forEach((character, index) => {
      const span = document.createElement('span');
      span.className = 'char';
      span.style.setProperty('--i', index);
      span.textContent = character;
      element.appendChild(span);
    });
    element.setAttribute('aria-label', text);
  }

  function boot() {
    splitWish();
    buildSprites();
    try {
      const fir = window.createNoelFir(mulberry32(0xDECE25));
      if (fir) {
        const front = document.createElement('canvas');
        front.id = 'foreground';
        front.setAttribute('aria-hidden','true');
        state.foreground = front.getContext('2d');
        if (state.foreground) {
          state.fir = fir;
          canvas.after(fir.surface,front);
        }
      }
    } catch (error) {
      console.warn('Using the Canvas tree renderer.', error);
    }
    state.studio = window.createOrnamentStudio({
      state,
      view: ornamentView,
      redraw: startStaticPresentation,
      land(x,y) {
        spawnSparkBurst(x,y,16,true);
        audio.celebrate();
      }
    });
    state.startTime = performance.now() - jumpSeconds * 1000;
    state.lastFrame = performance.now();

    state.figures = window.createSkyFigures({
      state, sprites, redrawStill: startStaticPresentation, chime: audio.starNote,
      revealTime: TIMING.final / 1000
    });
    resize();
    setupEvents();

    if (stillMode) {
      syncPageClasses(performance.now() - state.startTime);
      state.reduced = false;
      state.elapsed = jumpSeconds;
      state.growth = jumpSeconds > TIMING.treeEnd / 1000 ? 1 : 0;
      requestAnimationFrame(animationFrame);
      return;
    }

    if (reduceMotion) {
      state.reduced = true;
      state.startTime = performance.now() - 9000;
      startStaticPresentation();
      return;
    }

    body.classList.add('is-lit');
    requestAnimationFrame(animationFrame);
  }

  boot();
})();
