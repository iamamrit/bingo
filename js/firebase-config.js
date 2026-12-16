/*
 * Cloud sync settings.
 * Leave `firebase` as null to play on a single device (no sign-in, nothing leaves this browser).
 * Fill it in to host from any device and give players a live screen; see README → "Play across devices".
 */
window.BINGO_CLOUD = {
  // Paste the web-app config from Firebase console → Project settings → Your apps, e.g.
  // firebase: { apiKey: 'AIza...', authDomain: 'my-bingo.firebaseapp.com', projectId: 'my-bingo', appId: '1:123:web:abc' },
  firebase: null,

  // Google accounts allowed to run the game. Keep this in step with firestore.rules.
  hostEmails: ['you@example.com'],

  // The game the host screen and players' screen connect to.
  gameId: 'office-bingo',
};
