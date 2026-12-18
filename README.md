# 🎱 Office Bingo Bash

A fun bingo-hosting helper that runs in the browser. It's plain HTML, CSS and JavaScript with no build step, so it works on **GitHub Pages** as-is.

## What it does

- **Pick a ball from the board:** tap or click a number and its hints pop up, then press **✅ Mark as rolled**. Close the popup with ✕, Esc, or a tap outside it; a single accidental tap never marks anything. **Double-tap** (or double-click) a number to mark it rolled straight away without hints. Tapping a number that's already called tells you when it came out; double-tap it to unmark. You can still type the number in the box under "Called so far": two digits open hints instantly, and for 1–9 press Enter or type a leading zero like `07`.
- **Guess-the-number hints:** each number has 3 hints in English and नेपाली, pitched for a mixed office crowd: cricket, Bollywood, Nepal, mythology, history, music, movies, science, software, management and civil engineering. They're listed trickiest first. Tap a hint to tick it off once you've read it out.
- **Phone-friendly:** on a phone the board comes first and the hint popup slides up from the bottom of the screen.
- **⏱️ 10-second guessing timer** with ticks and a buzzer.
- **Quick marking:** marking a ball plays a ding and lights up its tile, with no pop-up to dismiss, so you can go straight to the next number. The last ball and every number called so far are in the status strip at the top of the page.
- **Big board 1–99:** the board fills the page width and stretches to fit your screen height, so all 99 numbers stay visible without scrolling. Called numbers light up and the latest one glows.
- **🏆 Prize tracker:** Early Five, Top Line, Middle Line, Bottom Line, Four Corners and Full House are built in, and you can add your own. Claim a prize with the winner's name and it gets stamped **CLAIMED**, so everyone knows it's gone.
- **Ticket checker:** type a claimant's numbers to check them against the called list. There's also a 🙅 **Bogey!** button for false claims.
- **Extras:** undo, a random draw (🎲) if you have no ball machine, sound effects 🔔, read-aloud voice 🎙️, full screen, and a game title you can rename.
- **Auto-save:** called numbers, prizes, winners and settings are saved in the browser (localStorage) after every change, so refreshing the page or closing the tab won't lose your game. Only an open, not-yet-marked hint card is lost. The save is per browser and per web address, so it won't carry over to another device, another browser, a private window, or after you clear your browsing data.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `0`–`9` | Type a ball number (hints appear automatically) |
| `Enter` | Show hints for a single digit (1–9) |
| `T` | Start/stop the guessing timer |
| `R` | Mark the selected number as rolled |
| `Esc` | Close the pop-up |

## Run it locally

Double-click `index.html`. That's it.

## Publish on GitHub Pages

1. Create a new GitHub repository (for example `office-bingo`) and push these files to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Office Bingo Bash"
   git branch -M main
   git remote add origin https://github.com/<your-user>/office-bingo.git
   git push -u origin main
   ```
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then select `main` and `/ (root)`, and click **Save**.
4. After a minute your game is live at `https://<your-user>.github.io/office-bingo/`.

## Play across devices (host anywhere + players' screen)

Out of the box the game is saved in one browser. Add a free [Firebase](https://firebase.google.com/) project to get:

- **Host screen (`index.html`)**: anyone signs in with their own Google account and gets **their own game**. Only they can change it. The game lives in the cloud, so they can sign in on any phone or laptop and carry on where they left off.
- **Players' screen (`players.html?game=…`)**: anyone with the host's link or QR code can watch that host's game live (last ball, board, called numbers, prize winners). No sign-in needed. Each host's **📱 Players** button shows the QR code for their own game.

One-time setup (about 10 minutes, free Spark plan):

1. Go to the [Firebase console](https://console.firebase.google.com/), click **Create a project**, and give it a name (e.g. `office-bingo`). You can skip Google Analytics.
2. **Add a web app:** on the project home, click the **`</>` (Web)** icon, give it a nickname, and register it (no hosting needed). Copy the `firebaseConfig` values it shows.
3. **Turn on Google sign-in:** **Security → Authentication → Get started → Sign-in method → Google → Enable → Save**. Then open **Settings → Authorized domains**, click **Add domain**, and add `<your-user>.github.io`.
4. **Create the database:** **Databases & Storage → Firestore → Create database**. Pick a nearby location (e.g. `asia-south1`, Mumbai) and **Start in production mode**.
5. **Protect each game:** in Firestore, open the **Rules** tab, paste the contents of [`firestore.rules`](firestore.rules), and click **Publish**.
6. **Connect the site:** edit [`js/firebase-config.js`](js/firebase-config.js), paste the config from step 2 as `firebase: { ... }`, then commit and push.

Then open `https://<your-user>.github.io/<repo>/`, sign in with Google, and press **📱 Players** to show the QR code.

Notes:

- The Firebase web config isn't a secret (it's meant to be public); the Firestore rules are what stop anyone from changing someone else's game.
- Games and winner names are stored in your Firebase project. Players' screens only read them. Anyone who can open the site can create a game on your free project.
- Sign-in needs the site served over `https://` (GitHub Pages) or `http://localhost`, not opened as a file.
- **🔄 New game** clears your own game; it doesn't affect anyone else's.
- **This-device mode:** on the sign-in screen, **💾 Play on this device only** skips sign-in and keeps the game in that browser (the players' screen then only updates in the same browser, e.g. a projector window). Switch either way from the **📱 Players** dialog. When you switch back to online hosting, your online game replaces this device's game.
- Without the setup, `players.html` still works in the same browser, e.g. in a second window on a projector.

## My tickets (players)

On the players' screen, each player can load their own Tambola tickets. Tickets are marked automatically as the host calls numbers.

1. Tap **🎟️ My tickets → 📸 Add**.
2. **Copy ChatGPT prompt**, then **Open ChatGPT ↗**. Attach a clear, straight photo of your tickets, paste the prompt and send.
3. Copy ChatGPT's answer (one line per ticket, like `Ticket 396: 19 31 54 62 83 | 3 25 40 65 89 | 27 42 59 76 90`), paste it into the box, and tap **✅ Add tickets**.
4. Compare the cards with your paper tickets. A **⚠ Check** tag means a number may be misread, for example two numbers in one column or a number above 90. Fix it under **⚙️**.

Then:

- Called numbers get a dauber circle on your tickets, each ticket shows how many of its numbers are called (e.g. `7/15`), and numbers on your tickets have a yellow dot on the board.
- **🔥 One number away:** shows what you need (e.g. `Ticket 396 · Top Line → needs 83`). The needed numbers glow on the board and on the ticket, with a beep, a buzz and a message.
- **Win:** a full-screen **🎉 TAMBOLA!** alert with fanfare and vibration. Shout and claim it with the host!
- Prizes are matched to the host's prizes **by name**: Early Five, Top/Middle/Bottom Line, Four Corners and Full House. Once the host marks one as won, it stops alerting and shows struck through. Renamed or custom prizes aren't checked automatically.
- Phones block sound and vibration until you tap, so tap **🔔 Enable alerts** once after opening the page. The screen stays awake while you have tickets.
- **⚙️** also lets you edit or remove tickets, turn sound and vibration on or off, run **Test win alert**, and **📤 Share my tickets**. Sharing sends a link that adds your tickets to a friend's phone.
- Tickets are saved only on that phone (in the browser). They're never sent to the host or to Firebase, and they stay after a refresh or a new game.

## Customising

- **Theme colours:** blue `#2A7DE1`, yellow `#FFC600`, navy `#00358E` and midnight `#002D61`. They're CSS variables at the top of [`css/styles.css`](css/styles.css).
- **Number of balls and timer:** change `BALL_COUNT` and `TIMER_SECONDS` at the top of [`js/app.js`](js/app.js).
- **Default prizes:** edit `DEFAULT_PRIZES` in [`js/app.js`](js/app.js), or just add and remove prizes on the page.
- **Hints:** they're plain text at the top of [`js/hints.js`](js/hints.js), organised by number. A line with just a number starts that ball, and the 3 lines under it are its hints, trickiest first. Write `__` where the number would go (e.g. `Friday the __`); it's filled in on the big reveal. Don't use the backtick character (`` ` ``) inside hints.
- **Housie calls:** edit the `CALLS` list in [`js/hints.js`](js/hints.js).
