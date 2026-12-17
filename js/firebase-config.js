/*
 * Cloud sync settings.
 * Leave `firebase` as null to play on a single device (no sign-in, nothing leaves this browser).
 * With a Firebase config, anyone can sign in with Google and host their own game; see README → "Play across devices".
 */
window.BINGO_CLOUD = {
  // Web-app config from Firebase console → Project settings → Your apps (safe to be public).
  firebase: {
    apiKey: 'AIzaSyAK2R6cUFrAghH4USa4GLjwY9KGXun3azk',
    authDomain: 'officebingo.firebaseapp.com',
    projectId: 'officebingo',
    storageBucket: 'officebingo.firebasestorage.app',
    messagingSenderId: '915103663098',
    appId: '1:915103663098:web:2f1bfb63cfccb1a6e71a43',
  },
};
