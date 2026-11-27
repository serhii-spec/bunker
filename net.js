// Синхронізація кімнат: Firebase (справжня гра) або імітація між вкладками (для перевірки).
// Обидва варіанти мають однаковий інтерфейс у стилі Firestore: doc(path).get/set/onSnapshot, collection(path).onSnapshot.
(function () {
  "use strict";
  const load = (src) => new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => fail(new Error("не завантажився " + src)); document.head.appendChild(s); });
  const FB = "https://www.gstatic.com/firebasejs/10.12.2/";

  // ---- Імітація: localStorage + подія storage між вкладками ----
  function MockDB() {
    const K = (p) => "mockdb:" + p;
    const subs = new Set();
    const notify = () => subs.forEach((f) => { try { f(); } catch (e) {} });
    window.addEventListener("storage", (e) => { if (!e.key || e.key.startsWith("mockdb:")) notify(); });
    const snap = (path) => { const raw = localStorage.getItem(K(path)); return { id: path.split("/").pop(), exists: raw != null, data: () => (raw ? JSON.parse(raw) : undefined), metadata: { fromCache: false } }; };
    const sub = (f) => { subs.add(f); setTimeout(f, 0); return () => subs.delete(f); };
    return {
      doc(path) {
        return {
          get: async () => snap(path),
          set: async (d) => { localStorage.setItem(K(path), JSON.stringify(d)); notify(); },
          onSnapshot: (cb) => sub(() => cb(snap(path))),
        };
      },
      collection(path) {
        return {
          onSnapshot: (cb) => sub(() => {
            const pre = K(path) + "/";
            const docs = [];
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k.startsWith(pre) && !k.slice(pre.length).includes("/")) docs.push(snap(path + "/" + k.slice(pre.length)));
            }
            cb({ docs });
          }),
        };
      },
    };
  }

  // Повертає { db, uid } або null, якщо онлайн недоступний
  async function connect() {
    const qs = new URLSearchParams(location.search);
    if (qs.has("mock")) {
      let uid = sessionStorage.getItem("mock.uid");
      if (!uid) { uid = "m" + Math.random().toString(36).slice(2, 10); sessionStorage.setItem("mock.uid", uid); }
      return { db: MockDB(), uid, mock: true };
    }
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg) return null;
    await load(FB + "firebase-app-compat.js");
    await load(FB + "firebase-auth-compat.js");
    await load(FB + "firebase-firestore-compat.js");
    const app = window.firebase.initializeApp(cfg);
    const auth = app.auth();
    // Вхід без реєстрації. Якщо Firebase відмовив — показуємо причину, а не крутимо спінер вічно.
    const user = auth.currentUser || (await new Promise((ok, fail) => {
      const t = setTimeout(() => fail(new Error("немає зв'язку з сервером")), 15000);
      const u = auth.onAuthStateChanged((x) => { if (x) { clearTimeout(t); u(); ok(x); } });
      auth.signInAnonymously().catch((e) => { clearTimeout(t); u(); fail(new Error(e.code === "auth/operation-not-allowed" ? "в Firebase не увімкнено анонімний вхід" : e.code || e.message)); });
    }));
    const db = app.firestore();
    db.settings({ ignoreUndefinedProperties: true, experimentalAutoDetectLongPolling: true, merge: true });
    return { db, uid: user.uid };
  }
  window.BunkerNet = { connect };
})();
