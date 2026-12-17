/*
 * Thin wrapper around Firebase (Google sign-in + one Firestore document per game).
 * Every signed-in host gets their own game, stored at games/{their user id}.
 * The SDK is only downloaded when js/firebase-config.js has a Firebase config.
 */
(function (global) {
  'use strict';

  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const cfg = global.BINGO_CLOUD || {};
  const enabled = Boolean(cfg.firebase && cfg.firebase.apiKey && cfg.firebase.projectId);

  let ready = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.append(s);
    });
  }

  function init(withAuth) {
    if (!enabled) return Promise.reject(new Error('Cloud sync is not set up.'));
    if (!ready) {
      ready = (async () => {
        await loadScript(`${SDK}firebase-app-compat.js`);
        if (withAuth) await loadScript(`${SDK}firebase-auth-compat.js`);
        await loadScript(`${SDK}firebase-firestore-compat.js`);
        global.firebase.initializeApp(cfg.firebase);
        return global.firebase;
      })();
    }
    return ready;
  }

  const gameDoc = (gameId) => global.firebase.firestore().collection('games').doc(gameId);

  global.BingoCloud = {
    enabled,
    initHost: () => init(true),
    initViewer: () => init(false),

    /** Game ids are Firebase user ids: letters, digits, - and _. */
    isValidGameId: (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(id),

    onAuthChange: (cb) => global.firebase.auth().onAuthStateChanged(cb),
    signIn: () => global.firebase.auth().signInWithPopup(new global.firebase.auth.GoogleAuthProvider()),
    signOut: () => global.firebase.auth().signOut(),

    /** Calls cb(data | null, { fromThisDevice, fromCache }) on every change. Returns an unsubscribe function. */
    watchGame(gameId, cb, onError) {
      return gameDoc(gameId).onSnapshot({ includeMetadataChanges: true }, (snap) => {
        cb(snap.exists ? snap.data() : null, {
          fromThisDevice: snap.metadata.hasPendingWrites,
          fromCache: snap.metadata.fromCache,
        });
      }, onError);
    },

    saveGame(gameId, data) {
      return gameDoc(gameId).set({ ...data, updatedAt: global.firebase.firestore.FieldValue.serverTimestamp() });
    },
  };
})(window);
