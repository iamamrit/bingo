/*
 * Cloud sync settings.
 * Leave `firebase` as null to play on a single device (no sign-in, nothing leaves this browser).
 * Fill it in to host from any device and give players a live screen; see README → "Play across devices".
 */
window.BINGO_CLOUD = {
  // Paste the web-app config from Firebase console → Project settings → Your apps, e.g.
  // firebase: { apiKey: 'AIza...', authDomain: 'my-bingo.firebaseapp.com', projectId: 'my-bingo', appId: '1:123:web:abc' },
  firebase: {
    apiKey: 'AIzaSyAK2R6cUFrAghH4USa4GLjwY9KGXun3azk',
    authDomain: 'officebingo.firebaseapp.com',
    projectId: 'officebingo',
    storageBucket: 'officebingo.firebasestorage.app',
    messagingSenderId: '915103663098',
    appId: '1:915103663098:web:2f1bfb63cfccb1a6e71a43',
  },

  // Google accounts allowed to run the game. Keep this in step with firestore.rules.
  hostEmails: ['er.amritpoudel@gmail.com'],

  // The game the host screen and players' screen connect to.
  gameId: 'office-bingo',
};
