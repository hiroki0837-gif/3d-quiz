// =====================================================================
//  通信レイヤー（司会画面・参加者画面で共通）
//   - Firebase Realtime Database モード（本番：スマホから参加）
//   - デモモード（Firebase 未設定時：同じPCの別タブ間で BroadcastChannel）
// =====================================================================
(function () {
  const FB_VER = "10.12.2";
  const FB_LIBS = ["app", "auth", "database"].map(
    (n) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${n}-compat.js`
  );

  function loadScript(src) {
    return new Promise((ok, ng) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => ng(new Error("読み込み失敗: " + src));
      document.head.appendChild(s);
    });
  }

  function randId(n) {
    const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    const a = crypto.getRandomValues(new Uint32Array(n));
    for (let i = 0; i < n; i++) s += c[a[i] % c.length];
    return s;
  }

  // ---------------------------------------------------------------- Firebase
  async function connectFirebase(room) {
    for (const src of FB_LIBS) await loadScript(src);
    const cfg = window.QUIZ_CONFIG.firebase;
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
    const auth = app.auth();
    const cred = await auth.signInAnonymously();
    const uid = cred.user.uid;
    const db = app.database();
    const base = db.ref("rooms/" + room);

    let offset = 0;
    db.ref(".info/serverTimeOffset").on("value", (s) => (offset = s.val() || 0));
    let online = true;

    const net = {
      mode: "firebase",
      room,
      uid,
      serverNow: () => Date.now() + offset,
      serverTimestamp: firebase.database.ServerValue.TIMESTAMP,
      isOnline: () => online,

      // ---- 司会
      async claimHost() {
        const r = await base.child("host").transaction((cur) => (cur ? undefined : uid));
        const v = r.snapshot.val();
        return v === uid;
      },
      // 紙のQRコード用：固定の「案内用の部屋」に、今日の部屋コードを書いておく（2026-12-10）
      async setLobby(lobby, to) {
        const lb = db.ref("rooms/" + lobby);
        const r = await lb.child("host").transaction((cur) => (cur ? undefined : uid));
        if (r.snapshot.val() !== uid) return false;
        await lb.child("state").set({ to, ts: firebase.database.ServerValue.TIMESTAMP });
        return true;
      },
      // 最初に案内用の部屋を使ったPC以外（お店のPCなど）からは、鍵で署名した案内先を書く（2026-12-11）
      async setLobbySigned(lobby, to, jwk) {
        const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
        const ts = Date.now() + offset;
        const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(lobby + "|" + to + "|" + ts));
        const b64 = btoa(String.fromCharCode(...new Uint8Array(sig)));
        await db.ref("rooms/" + lobby + "/players/" + uid).set({ to, ts, sig: b64 });
        return true;
      },
      setState(s) {
        return base.child("state").set(Object.assign({}, s, { ts: firebase.database.ServerValue.TIMESTAMP }));
      },
      onPlayers(cb) {
        base.child("players").on("value", (s) => cb(s.val() || {}));
      },
      watchAnswers(qKey, cb) {
        const ref = base.child("answers/" + qKey);
        const h = ref.on("value", (s) => cb(s.val() || {}));
        return () => ref.off("value", h);
      },
      async fetchAnswers(qKey) {
        const s = await base.child("answers/" + qKey).once("value");
        return s.val() || {};
      },

      // ---- 参加者
      onState(cb) {
        base.child("state").on("value", (s) => cb(s.val()));
      },
      register(profile) {
        return base.child("players/" + uid).set(Object.assign({}, profile, { at: firebase.database.ServerValue.TIMESTAMP }));
      },
      async getMyProfile() {
        const s = await base.child("players/" + uid).once("value");
        return s.val();
      },
      async answer(qKey, data) {
        await base.child("answers/" + qKey + "/" + uid).set(Object.assign({}, data, { at: firebase.database.ServerValue.TIMESTAMP }));
      },
      async getMyAnswer(qKey) {
        const s = await base.child("answers/" + qKey + "/" + uid).once("value");
        return s.val();
      },
    };
    // 接続状態の通知は net を作ったあとに受け取る（先に届くと「net の準備前」で止まっていた）
    db.ref(".info/connected").on("value", (s) => {
      online = !!s.val();
      net.onConnection && net.onConnection(online);
    });
    return net;
  }

  // ---------------------------------------------------------------- デモ
  function connectDemo(room, role) {
    const key = "quizdemo-" + room;
    const ch = new BroadcastChannel(key);
    let uid;
    if (role === "host") uid = "host";
    else {
      // タブごとに別人として扱う
      uid = sessionStorage.getItem("quiz-demo-uid");
      if (!uid) {
        uid = "demo-" + randId(8);
        sessionStorage.setItem("quiz-demo-uid", uid);
      }
    }

    const net = { mode: "demo", room, uid, serverNow: () => Date.now(), serverTimestamp: 0, isOnline: () => true };

    if (role === "host") {
      let db;
      try {
        db = JSON.parse(localStorage.getItem(key)) || null;
      } catch (e) {
        db = null;
      }
      db = db || { players: {}, answers: {}, state: null };
      const save = () => {
        try {
          localStorage.setItem(key, JSON.stringify(db));
        } catch (e) {}
      };
      let playersCb = () => {};
      const answerWatch = {};
      const firePlayers = () => playersCb(Object.assign({}, db.players));
      const fireAnswers = (q) => answerWatch[q] && answerWatch[q].forEach((f) => f(Object.assign({}, db.answers[q] || {})));

      ch.onmessage = (ev) => {
        const m = ev.data;
        if (m.k === "hello") {
          ch.postMessage({ k: "state", s: db.state, to: m.uid, me: db.players[m.uid] || null, ans: m.q ? (db.answers[m.q] || {})[m.uid] || null : null });
        } else if (m.k === "reg") {
          db.players[m.uid] = Object.assign({}, m.p, { at: Date.now() });
          save();
          firePlayers();
        } else if (m.k === "ans") {
          db.answers[m.q] = db.answers[m.q] || {};
          if (!db.answers[m.q][m.uid]) {
            db.answers[m.q][m.uid] = Object.assign({}, m.a, { at: Date.now() });
            save();
            fireAnswers(m.q);
          }
        }
      };

      Object.assign(net, {
        async claimHost() {
          return true;
        },
        setState(s) {
          db.state = Object.assign({}, s, { ts: Date.now() });
          save();
          ch.postMessage({ k: "state", s: db.state });
        },
        onPlayers(cb) {
          playersCb = cb;
          firePlayers();
        },
        watchAnswers(q, cb) {
          (answerWatch[q] = answerWatch[q] || []).push(cb);
          cb(Object.assign({}, db.answers[q] || {}));
          return () => (answerWatch[q] = (answerWatch[q] || []).filter((f) => f !== cb));
        },
        async fetchAnswers(q) {
          return Object.assign({}, db.answers[q] || {});
        },
        // デモ用：模擬参加者
        fakeRegister(fuid, p) {
          db.players[fuid] = Object.assign({}, p, { at: Date.now() });
          save();
          firePlayers();
        },
        fakeAnswer(q, fuid, a) {
          db.answers[q] = db.answers[q] || {};
          if (db.answers[q][fuid]) return;
          db.answers[q][fuid] = Object.assign({}, a, { at: Date.now() });
          save();
          fireAnswers(q);
        },
      });
    } else {
      let stateCb = () => {};
      let pendingMe = null;
      ch.onmessage = (ev) => {
        const m = ev.data;
        if (m.k === "state" && (!m.to || m.to === uid)) {
          if (m.to) pendingMe = m;
          stateCb(m.s);
        }
      };
      Object.assign(net, {
        onState(cb) {
          stateCb = cb;
          ch.postMessage({ k: "hello", uid });
        },
        register(p) {
          localStorage.setItem("quiz-demo-me-" + uid, JSON.stringify(p));
          ch.postMessage({ k: "reg", uid, p });
          return Promise.resolve();
        },
        async getMyProfile() {
          try {
            return JSON.parse(localStorage.getItem("quiz-demo-me-" + uid));
          } catch (e) {
            return null;
          }
        },
        answer(q, a) {
          ch.postMessage({ k: "ans", uid, q, a });
          return Promise.resolve();
        },
        async getMyAnswer() {
          return null;
        },
      });
    }
    return Promise.resolve(net);
  }

  window.QuizNet = {
    randId,
    useFirebase: () => !!(window.QUIZ_CONFIG && window.QUIZ_CONFIG.firebase),
    connect(room, role) {
      return this.useFirebase() ? connectFirebase(room) : connectDemo(room, role);
    },
    // 紙のQRコード（部屋コードなし）で開いたとき：案内用の部屋から今日の部屋コードと、その部屋の場面を読む
    async lobbyRoom(lobby) {
      if (!this.useFirebase()) return null;
      for (const src of FB_LIBS) await loadScript(src);
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(window.QUIZ_CONFIG.firebase);
      await app.auth().signInAnonymously();
      const db = app.database();
      // 案内先の候補：最初のPCが書いたもの（state）と、鍵で署名されたもの（players）。一番新しいものを使う
      const lb = (await db.ref("rooms/" + lobby).once("value")).val() || {};
      let best = lb.state && lb.state.to ? { to: lb.state.to, ts: lb.state.ts || 0 } : null;
      const pub = window.QUIZ_CONFIG.lobbyKey;
      if (pub && lb.players && crypto.subtle) {
        try {
          const key = await crypto.subtle.importKey("jwk", pub, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
          for (const p of Object.values(lb.players)) {
            if (!p || !p.to || !p.sig || !p.ts || (best && p.ts <= best.ts)) continue;
            const sig = Uint8Array.from(atob(p.sig), (c) => c.charCodeAt(0));
            const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, sig, new TextEncoder().encode(lobby + "|" + p.to + "|" + p.ts));
            if (ok) best = { to: p.to, ts: p.ts };
          }
        } catch (e) {}
      }
      const to = best && best.to;
      if (!to) return null;
      const phase = (await db.ref("rooms/" + to + "/state/phase").once("value")).val();
      return { room: String(to).toUpperCase(), phase };
    },
  };
})();
