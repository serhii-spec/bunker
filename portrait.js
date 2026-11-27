/* Процедурні портрети персонажів. Будуються лише з відкритих даних (стать, вік, професія),
   тож нічого прихованого не видають. Однакові на всіх телефонах: залежать тільки від зерна партії та id. */
(function (root) {
  "use strict";
  function h32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(seed) { let a = h32(seed); return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  const SKIN = ["#f2cba9", "#e6b48e", "#d39b72", "#b57a52", "#8d5a3b", "#f6d9bf"];
  const HAIR = ["#2a1c13", "#4a2f1d", "#6e4a2a", "#b98a45", "#171717", "#7b3220", "#3a2a22"];

  // одяг і головний убір за професією
  const LOOK = {
    surgeon: { body: "#2f7f7a", det: "vneck", hat: "scrubcap", hatC: "#2f7f7a", mask: true },
    nurse: { body: "#4a93a6", det: "vneck", hat: "scrubcap", hatC: "#6fb2c2" },
    pharm: { body: "#e9e6de", det: "labcoat", under: "#3f5d7a", glasses: 0.6 },
    vet: { body: "#5b8a52", det: "vneck" },
    elec: { body: "#33465c", det: "buttons", hat: "hardhat", hatC: "#e8b524" },
    mech: { body: "#2f4f7a", det: "overalls", hat: "cap", hatC: "#9a2e25" },
    agro: { body: "#7a8a43", det: "collar", hat: "straw" },
    cook: { body: "#ece8de", det: "chef", hat: "toque" },
    farmer: { body: "#8a3b2c", det: "plaid", hat: "straw" },
    police: { body: "#22304a", det: "uniform", hat: "peaked", hatC: "#1b2538", badge: "#d9b44a" },
    soldier: { body: "#4e5b37", det: "uniform", hat: "helmet", hatC: "#56623d" },
    psych: { body: "#6b3b47", det: "cardigan", under: "#d8cfc0", glasses: 0.7 },
    teacher: { body: "#5a4a7a", det: "cardigan", under: "#e2dccf", glasses: 0.6 },
    chem: { body: "#e9e6de", det: "labcoat", under: "#5a6b3f", goggles: true },
    builder: { body: "#e0782a", det: "vest", under: "#3b3f45", hat: "hardhat", hatC: "#f0f0ea" },
    arch: { body: "#1c1d20", det: "turtle", glasses: 0.8 },
    radio: { body: "#6b6040", det: "collar", phones: true },
    pilot: { body: "#e9ecef", det: "pilot", hat: "peaked", hatC: "#1d2740", badge: "#e0b84c" },
    trucker: { body: "#7a3328", det: "plaid", hat: "cap", hatC: "#2c5a8a" },
    rescuer: { body: "#d9692a", det: "vest", under: "#2a3340", hat: "rescue", hatC: "#e2552d" },
    ranger: { body: "#3f5a3a", det: "collar", hat: "beanie", hatC: "#5d6b3a" },
    dev: { body: "#4a4f57", det: "hoodie", phonesNeck: true, glasses: 0.4 },
    blogger: { body: "#c4577a", det: "hoodie" },
    lawyer: { body: "#22252b", det: "suit", under: "#e8e6e0", tie: "#7a2232" },
    account: { body: "#c9d2dc", det: "shirt", tie: "#2c4a6b", glasses: 0.75 },
    priest: { body: "#141518", det: "cleric" },
    weld: { body: "#3b3f45", det: "overalls", hat: "hardhat", hatC: "#5a5f66", goggles: true },
    plumb: { body: "#2f5f8a", det: "overalls", hat: "cap", hatC: "#2f5f8a" },
    miner: { body: "#2a2c30", det: "overalls", hat: "hardhat", hatC: "#d9a520" },
    tower: { body: "#e0782a", det: "vest", under: "#33465c", hat: "hardhat", hatC: "#e8e8e0" },
    disp: { body: "#33465c", det: "shirt", phones: true },
    dentist: { body: "#e9e6de", det: "labcoat", under: "#4a93a6" },
    epid: { body: "#e9e6de", det: "labcoat", under: "#7a3328", glasses: 0.6 },
    geo: { body: "#7a6a43", det: "plaid", hat: "beanie", hatC: "#8a5a2c" },
    train: { body: "#1d2740", det: "uniform", hat: "peaked", hatC: "#1d2740", badge: "#c9a24a" },
    sailor: { body: "#1d3a5a", det: "turtle", hat: "beanie", hatC: "#2b4f7a" },
    bee: { body: "#e8d7a0", det: "collar", hat: "straw" },
    k9: { body: "#3f4a3a", det: "uniform" },
    physprof: { body: "#5a4a3a", det: "suit", under: "#e2dccf", tie: "#3a5a3a", glasses: 0.8 },
    fitness: { body: "#c4302b", det: "hoodie" },
    escort: { body: "#8a1f3d", det: "vneck" },
    astro: { body: "#3b2a6b", det: "cardigan", under: "#c9b8e0" },
    dealer: { body: "#2a2a2e", det: "hoodie" },
    bandit: { body: "#26282d", det: "turtle" },
    somm: { body: "#1c1d20", det: "suit", under: "#e8e6e0", tie: "#6b1f2e" },
    tamada: { body: "#7a2232", det: "suit", under: "#e8e6e0", tie: "#d9b44a" },
    deputy: { body: "#2c3a55", det: "suit", under: "#e8e6e0", tie: "#2c5a8a" },
    collector: { body: "#22252b", det: "turtle" },
    model: { body: "#e8e6e0", det: "turtle" },
    dj: { body: "#1c1d20", det: "hoodie", phonesNeck: true },
    barista: { body: "#5a3a2a", det: "collar" },
    market: { body: "#4a6b3f", det: "cardigan", under: "#e0d8c8" },
    courier: { body: "#e8b524", det: "hoodie", hat: "cap", hatC: "#e8b524" },
    mallguard: { body: "#22252b", det: "uniform", badge: "#c9c9c9" },
    psychic: { body: "#4a2a5a", det: "cardigan", under: "#1c1d20" },
    infogypsy: { body: "#e8e6e0", det: "shirt" },
  };

  function portrait(c, seed, opts) {
    const r = rnd(String(seed) + ":" + c.id);
    const look = LOOK[c.profId] || { body: "#555", det: "collar" };
    const f = c.gender === "f";
    // поки вік не розкрито — нейтральний портрет без сивини й зморшок; та сама людина після розкриття
    const age = opts && opts.hideAge ? 36 : c.age;
    const skin = pick(r, SKIN);
    const shade = "rgba(0,0,0,.18)";
    let hair = pick(r, HAIR);
    const rG1 = r(), rG2 = r(), rGl = r(), rBe = r(), rBa = r(), rLo = r();
    if (age >= 68) hair = "#dcdcd6"; else if (age >= 56) hair = rG1 < 0.7 ? "#9d9d98" : hair; else if (age >= 46 && rG2 < 0.35) hair = "#7d7a75";
    const glasses = look.glasses ? rGl < look.glasses : rGl < (age >= 58 ? 0.45 : 0.15);
    const beard = !f && rBe < 0.38 && !look.mask;
    const bald = !f && age >= 48 && rBa < 0.45;
    const longHair = f ? rLo < 0.75 : rLo < 0.06;
    const style = f ? pick(r, ["long", "bob", "bun", "long"]) : pick(r, ["crop", "side", "crop", "curly"]);
    const hasHat = !!look.hat;
    const out = [];
    const P = (d, fill, extra) => out.push(`<path d="${d}" fill="${fill}"${extra || ""}/>`);

    // тло
    out.push(`<rect width="120" height="120" rx="14" fill="#1f2329"/>`);
    out.push(`<circle cx="60" cy="58" r="44" fill="#262b33"/>`);
    // довге волосся позаду
    if (longHair && (style === "long" || !f) && !(hasHat && ["helmet", "hardhat", "rescue"].includes(look.hat))) P("M38 52 C36 26 84 26 82 52 L86 88 C76 94 44 94 34 88 Z", hair);
    if (f && style === "bob" && !hasHat) P("M38 52 C36 28 84 28 82 52 L83 72 C76 76 44 76 37 72 Z", hair);
    // тулуб
    P("M12 122 C14 98 33 87 60 87 C87 87 106 98 108 122 Z", look.body);
    // шия
    out.push(`<rect x="51" y="70" width="18" height="20" rx="6" fill="${skin}"/><rect x="51" y="70" width="18" height="20" rx="6" fill="${shade}"/>`);
    attire(look, out, P, skin);
    // вуха й голова
    out.push(`<ellipse cx="41" cy="57" rx="4" ry="5.5" fill="${skin}"/><ellipse cx="79" cy="57" rx="4" ry="5.5" fill="${skin}"/>`);
    out.push(`<ellipse cx="60" cy="55" rx="19" ry="23" fill="${skin}"/>`);
    // борода
    if (beard) P("M41.5 58 C43 79 51 81 60 81 C69 81 77 79 78.5 58 C75 70 67 73 60 73 C53 73 45 70 41.5 58 Z", hair);
    // вік
    const line = (d, o) => out.push(`<path d="${d}" fill="none" stroke="rgba(60,30,20,${o})" stroke-width="1.1" stroke-linecap="round"/>`);
    if (age >= 45) { line("M49 60 Q52 61.5 55 60", 0.35); line("M65 60 Q68 61.5 71 60", 0.35); }
    if (age >= 55) { line("M51 40 Q60 38 69 40", 0.3); line("M53 64 Q52 68 54 71", 0.3); line("M67 64 Q68 68 66 71", 0.3); }
    if (age >= 66) { line("M50 43.5 Q60 41.5 70 43.5", 0.28); }
    // обличчя
    const browY = 48 + (r() < 0.5 ? 0 : 1);
    out.push(`<path d="M48 ${browY} Q52 ${browY - 2.4} 56 ${browY}" stroke="${hair === "#dcdcd6" ? "#a9a9a3" : hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`);
    out.push(`<path d="M64 ${browY} Q68 ${browY - 2.4} 72 ${browY}" stroke="${hair === "#dcdcd6" ? "#a9a9a3" : hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`);
    out.push(`<ellipse cx="52" cy="55" rx="2.2" ry="2.5" fill="#1c1a19"/><ellipse cx="68" cy="55" rx="2.2" ry="2.5" fill="#1c1a19"/>`);
    out.push(`<path d="M60.5 56 L58 63.5 L61.5 63.5" fill="none" stroke="rgba(80,40,25,.45)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (!look.mask || true) {
      const smile = r() < 0.5 ? 2.5 : 0.8;
      out.push(`<path d="M54 69.5 Q60 ${69.5 + smile} 66 69.5" fill="none" stroke="${beard ? "#2a1a14" : "#8a4a3c"}" stroke-width="1.8" stroke-linecap="round"/>`);
    }
    if (beard && r() < 0.6) P("M52 67 Q60 63.5 68 67 Q60 66 52 67 Z", hair, ` stroke="${hair}" stroke-width="1.6"`);
    if (f && r() < 0.4) out.push(`<circle cx="41" cy="62" r="1.4" fill="#d9b44a"/><circle cx="79" cy="62" r="1.4" fill="#d9b44a"/>`);
    // волосся спереду
    if (!hasHat || ["straw", "cap", "peaked", "phones"].includes(look.hat)) hairFront(f, style, bald, hair, P, out, r);
    // окуляри
    if (look.goggles) {
      out.push(`<rect x="44" y="49" width="32" height="12" rx="6" fill="rgba(170,210,230,.35)" stroke="#d8dde2" stroke-width="2"/>`);
    } else if (glasses) {
      const gc = pick(r, ["#d8d4cc", "#1a1a1a", "#8a5a2a"]);
      out.push(`<circle cx="52" cy="55" r="5.6" fill="rgba(255,255,255,.06)" stroke="${gc}" stroke-width="1.6"/><circle cx="68" cy="55" r="5.6" fill="rgba(255,255,255,.06)" stroke="${gc}" stroke-width="1.6"/><path d="M57.6 55 L62.4 55" stroke="${gc}" stroke-width="1.6"/>`);
    }
    if (look.mask) out.push(`<path d="M47 78 Q60 84 73 78 L72 86 Q60 90 48 86 Z" fill="#cfe3e2"/><path d="M47 79 L41 72 M73 79 L79 72" stroke="#cfe3e2" stroke-width="1.2"/>`);
    hat(look, out, P, r);
    if (look.phones) out.push(`<path d="M38 56 C38 26 82 26 82 56" fill="none" stroke="#2a2a2a" stroke-width="4"/><rect x="33" y="50" width="9" height="15" rx="3" fill="#3a3a3a"/><rect x="78" y="50" width="9" height="15" rx="3" fill="#3a3a3a"/>`);
    if (look.phonesNeck) out.push(`<path d="M42 92 C44 102 76 102 78 92" fill="none" stroke="#2a2a2a" stroke-width="3.5"/><rect x="37" y="86" width="9" height="11" rx="3" fill="#3a3a3a"/><rect x="74" y="86" width="9" height="11" rx="3" fill="#3a3a3a"/>`);
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Портрет: ${c.name}">${out.join("")}</svg>`;
  }

  function hairFront(f, style, bald, hair, P, out, r) {
    if (bald) {
      P("M41 54 C40 44 43 39 46 37 C44 42 44 48 45 55 Z", hair);
      P("M79 54 C80 44 77 39 74 37 C76 42 76 48 75 55 Z", hair);
      return;
    }
    if (f) {
      if (style === "bun") { out.push(`<circle cx="60" cy="27" r="8" fill="${hair}"/>`); P("M41 52 C39 30 81 30 79 52 C75 41 67 37 60 37 C53 37 45 41 41 52 Z", hair); return; }
      P("M40 56 C37 27 83 27 80 56 C78 44 72 37 62 36 C58 42 50 46 40 56 Z", hair);
      return;
    }
    if (style === "curly") {
      for (let i = 0; i < 7; i++) out.push(`<circle cx="${43 + i * 5.7}" cy="${36 + Math.abs(3 - i) * 1.6}" r="5.2" fill="${hair}"/>`);
      return;
    }
    if (style === "side") { P("M41 52 C38 27 84 27 79 52 C77 42 71 37 57 38 C50 40 45 44 41 52 Z", hair); return; }
    P("M41 50 C40 29 80 29 79 50 C75 40 67 36.5 60 36.5 C53 36.5 45 40 41 50 Z", hair);
  }

  function attire(L, out, P, skin) {
    const d = L.det;
    if (d === "vneck") P("M50 87 L60 101 L70 87 Z", skin);
    if (d === "labcoat") { P("M48 87 L60 106 L72 87 Z", L.under); P("M40 90 L60 122 L52 122 L36 96 Z", "#d6d2c8"); P("M80 90 L60 122 L68 122 L84 96 Z", "#d6d2c8"); }
    if (d === "buttons" || d === "shirt") { P("M52 87 L60 96 L68 87 Z", "rgba(255,255,255,.18)"); for (let i = 0; i < 3; i++) out.push(`<circle cx="60" cy="${100 + i * 7}" r="1.3" fill="rgba(0,0,0,.35)"/>`); }
    if (d === "overalls") { out.push(`<rect x="44" y="96" width="32" height="26" rx="3" fill="#24406a"/><path d="M44 98 L40 87 M76 98 L80 87" stroke="#24406a" stroke-width="5"/>`); }
    if (d === "collar" || d === "plaid") { P("M50 87 L60 97 L56 87 Z", "rgba(255,255,255,.22)"); P("M70 87 L60 97 L64 87 Z", "rgba(255,255,255,.22)"); }
    if (d === "plaid") { for (let i = 0; i < 5; i++) out.push(`<path d="M${20 + i * 20} 122 L${26 + i * 18} 92" stroke="rgba(0,0,0,.22)" stroke-width="3"/>`); out.push(`<path d="M16 108 L104 108" stroke="rgba(0,0,0,.18)" stroke-width="3"/>`); }
    if (d === "chef") { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) out.push(`<circle cx="${54 + j * 12}" cy="${100 + i * 9}" r="1.8" fill="#9a958a"/>`); P("M49 87 L60 93 L71 87 L71 91 L60 97 L49 91 Z", "#d8d3c6"); }
    if (d === "uniform") { P("M50 87 L60 98 L70 87 Z", "rgba(0,0,0,.25)"); out.push(`<rect x="22" y="96" width="14" height="4" rx="1" fill="rgba(255,255,255,.18)"/><rect x="84" y="96" width="14" height="4" rx="1" fill="rgba(255,255,255,.18)"/>`); if (L.badge) out.push(`<path d="M76 104 l4 -3 l4 3 l-1 5 h-6 z" fill="${L.badge}"/>`); }
    if (d === "cardigan") { P("M48 87 L60 112 L72 87 Z", L.under); for (let i = 0; i < 2; i++) out.push(`<circle cx="57" cy="${107 + i * 7}" r="1.4" fill="rgba(0,0,0,.35)"/>`); }
    if (d === "vest") { P("M46 87 L60 102 L74 87 Z", L.under); out.push(`<path d="M24 104 L48 104 M72 104 L96 104" stroke="#e8e6c8" stroke-width="3.5"/>`); }
    if (d === "turtle") out.push(`<rect x="48" y="80" width="24" height="12" rx="5" fill="#26272b"/>`);
    if (d === "pilot") { P("M52 87 L60 96 L68 87 Z", "#cfd4d9"); out.push(`<rect x="22" y="94" width="16" height="5" rx="1" fill="#1d2740"/><rect x="82" y="94" width="16" height="5" rx="1" fill="#1d2740"/><path d="M24 96.5 h12 M84 96.5 h12" stroke="#e0b84c" stroke-width="1.2"/>`); }
    if (d === "suit") { P("M48 87 L60 112 L72 87 Z", L.under); P("M47 87 L60 112 L52 122 L36 98 Z", "#2c3038"); P("M73 87 L60 112 L68 122 L84 98 Z", "#2c3038"); }
    if (d === "hoodie") { P("M40 90 C44 80 76 80 80 90 C72 96 48 96 40 90 Z", "rgba(0,0,0,.2)"); out.push(`<path d="M55 95 L54 108 M65 95 L66 108" stroke="#d8d8d8" stroke-width="1.4"/>`); }
    if (d === "cleric") out.push(`<rect x="54" y="84" width="12" height="6" rx="1.5" fill="#f2f2ee"/>`);
    if (L.tie) P("M58 89 L62 89 L64 112 L60 117 L56 112 Z", L.tie);
  }

  function hat(L, out, P, r) {
    const h = L.hat, c = L.hatC;
    if (!h) return;
    if (h === "helmet") { P("M35 50 C35 20 85 20 85 50 L88 53 L32 53 Z", c); out.push(`<path d="M42 52 Q44 74 52 78 M78 52 Q76 74 68 78" stroke="#2c3322" stroke-width="1.6" fill="none"/>`); }
    if (h === "hardhat" || h === "rescue") { P("M38 45 C38 21 82 21 82 45 Z", c); out.push(`<rect x="31" y="42" width="58" height="6" rx="3" fill="${c}"/><path d="M60 22 L60 44" stroke="rgba(0,0,0,.15)" stroke-width="4"/>`); if (h === "rescue") out.push(`<path d="M40 37 L80 37" stroke="#f0eed8" stroke-width="3"/>`); }
    if (h === "scrubcap") P("M39.5 47 C39 25 81 25 80.5 47 C72 42 48 42 39.5 47 Z", c);
    if (h === "toque") { out.push(`<rect x="43" y="22" width="34" height="14" fill="#f2efe8"/><circle cx="48" cy="18" r="9" fill="#f2efe8"/><circle cx="60" cy="14" r="10" fill="#f2efe8"/><circle cx="72" cy="18" r="9" fill="#f2efe8"/><rect x="41" y="34" width="38" height="7" rx="2" fill="#e2ddd1"/>`); }
    if (h === "peaked") { P("M38 40 C40 23 80 23 82 40 Z", c); P("M37 40 L83 40 L79 47 L41 47 Z", "#101318"); if (L.badge) out.push(`<circle cx="60" cy="34" r="3.2" fill="${L.badge}"/>`); }
    if (h === "cap") { P("M39 42 C40 24 80 24 81 42 Z", c); P("M39 42 L81 42 L92 47 L60 47 Z", "rgba(0,0,0,.45)"); }
    if (h === "straw") { out.push(`<ellipse cx="60" cy="39" rx="36" ry="7" fill="#d4ab5a"/>`); P("M44 39 C44 21 76 21 76 39 Z", "#dcb766"); out.push(`<rect x="44" y="33" width="32" height="4" fill="#8a5a2a"/>`); }
    if (h === "beanie") { P("M39 47 C38 23 82 23 81 47 Z", c); out.push(`<rect x="38" y="41" width="44" height="8" rx="3" fill="rgba(0,0,0,.25)"/>`); }
  }

  const API = { portrait };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.BunkerPortrait = API;
})(typeof window !== "undefined" ? window : globalThis);
