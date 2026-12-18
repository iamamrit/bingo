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

## Customising

- **Theme colours:** blue `#2A7DE1`, yellow `#FFC600`, navy `#00358E` and midnight `#002D61`. They're CSS variables at the top of [`css/styles.css`](css/styles.css).
- **Number of balls and timer:** change `BALL_COUNT` and `TIMER_SECONDS` at the top of [`js/app.js`](js/app.js).
- **Default prizes:** edit `DEFAULT_PRIZES` in [`js/app.js`](js/app.js), or just add and remove prizes on the page.
- **Hints:** they're plain text at the top of [`js/hints.js`](js/hints.js), organised by number. A line with just a number starts that ball, and the 3 lines under it are its hints, trickiest first. Write `__` where the number would go (e.g. `Friday the __`); it's filled in on the big reveal. Don't use the backtick character (`` ` ``) inside hints.
- **Housie calls:** edit the `CALLS` list in [`js/hints.js`](js/hints.js).
