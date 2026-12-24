# LumiTrack

A daily todo list for your Android phone and Windows PC, synced between them, with hourly reminders for unfinished tasks.

**Features:** weekly goals on their own Week tab (one-off or "3 times this week", optionally repeating), motivational quotes, Android home-screen widgets (a 4×2 list that switches between Today and Week, and a 2×2 "next up"), a sound when you tick off a task, hourly reminders with quiet hours and snooze, "Done" and "Snooze 1h" buttons on Android notifications, starred tasks, repeating tasks (every day, weekdays or chosen days), unfinished tasks carry over to the next day, drag to reorder, a progress bar for today, streaks, history, dark mode, works offline.

## One-time setup

### 1. Firebase (free; stores and syncs your list)

1. Go to <https://console.firebase.google.com>, click **Create a project**, name it e.g. `daily-todo`. You can turn Google Analytics off.
2. **Build → Authentication → Get started → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database.** Pick a location near you and choose **production mode**.
4. In Firestore, open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules), and click **Publish**. These rules make sure only you (and, if you join a team, your team leaders) can read your tasks. Publish them again whenever `firestore.rules` changes.
5. Click the gear icon → **Project settings** → under **Your apps** click the **`</>`** (Web) icon, register a web app (e.g. `LumiTrack`) (no hosting needed), and copy the `firebaseConfig` values into [`src/firebase-config.ts`](src/firebase-config.ts).

### 2. Build the apps

Every push to `main` makes GitHub Actions build both apps and publish them on the repository's **Releases** page:

- `LumiTrack-1.0.N.apk`: the Android app
- `LumiTrack-Setup-1.0.N.exe`: the Windows installer
- `LumiTrack-1.0.N-mac.dmg`: the Mac app (Apple Silicon and Intel)

## Installing

**Android:** open the Releases page on your phone (signed in to GitHub), download the `.apk` and open it. Allow "install unknown apps" for your browser when asked. Newer versions install over the old one.

After installing:
- Allow notifications when the app asks.
- In Settings, tap **Allow** next to "Exactly on the hour" so reminders aren't late.
- On Samsung, Xiaomi, OnePlus and similar phones, go to Android Settings → Apps → LumiTrack → Battery and choose **Unrestricted**, or reminders may be delayed.

**Windows:** download the `.exe` and run it. Windows SmartScreen may warn because the app isn't from the Microsoft Store: click **More info → Run anyway**. Closing the window keeps the app in the system tray so reminders continue. You can turn on **Start when I sign in to my PC** in Settings.

**Mac:** open the `.dmg` and drag **LumiTrack** into **Applications**. The app isn't registered with Apple (that needs a paid Apple Developer account), so the first time you open it macOS blocks it:

1. Open LumiTrack from Applications. macOS says it can't verify the app; click **Done** (or **Cancel**).
2. Open **System Settings → Privacy & Security**, scroll down to the message about LumiTrack, and click **Open Anyway**. Confirm with your password or Touch ID.

After that it opens normally. Closing the window keeps LumiTrack in the menu bar so reminders continue; quit it from the menu-bar icon or with ⌘Q. Allow notifications when macOS asks.

Create an account on one device and sign in with the same email and password on the other.

## Widgets (Android)

Long-press your home screen → **Widgets** → **LumiTrack**, and drag one out:

- **Today / Week** (4×2, resizable): tap **Today** or **Week** in its header to choose what it shows. Each widget remembers its choice, so you can place one of each. Today shows 🔥 progress, your 🏆 streak and unfinished tasks; Week shows your weekly goals. Tap a circle to tick a task off or add +1 to a goal (the app opens for a moment to save and sync it); tap **+** to add a task or goal. A motivational quote at the bottom changes every hour.
- **Next up** (2×2): a 🔥 progress ring, your next task, your 🏆 streak and a short quote.

The widgets update whenever the app changes your list. Changes made on your PC show up after you next open the app on your phone.

## How reminders work

- Once an hour, on the hour, outside your quiet hours (default 10 PM to 8 AM), you get one notification if you have unfinished tasks for today. It names the next task, starred tasks first.
- **Android:** the reminders for the next day or so are queued on the phone, so they arrive even when the app is closed. The **Done** button completes the task named in the notification; **Snooze 1h** pauses reminders on all your devices. If you finish tasks on your PC, the phone's queued reminders update the next time you open the app there.
- **Windows:** reminders come while the app is running (including when it's minimized to the tray).

## Developing

```bash
npm install
npm run dev          # web version at http://localhost:5173
npm test             # unit tests for the list, repeat, streak and reminder logic
npm run desktop      # run the desktop app
```

Android builds need the Android SDK (or just push and let GitHub Actions build).

### Android signing key

To make each new APK install as an update over the previous one, every build must be signed with the same key. The key is not stored in this repository. Add it as two repository secrets (Settings → Secrets and variables → Actions):

- `ANDROID_KEYSTORE_BASE64`: the keystore file, base64-encoded
- `ANDROID_KEYSTORE_PASSWORD`: its password (key alias `dailytodo`)

Without them, builds are signed with a temporary key: they still install, but you must uninstall the previous version first (your tasks are safe in Firebase).

## Teams

A team has an overall team leader (👑), offices with their own team leaders (⭐), and members. Members' lists are visible to the overall team leader and their own office's team leader. See [`docs/TEAM_PLAN.md`](docs/TEAM_PLAN.md) for the full plan.

- **Create a team:** Settings → Team → Create a team. You become the overall team leader, and a **Team** tab appears.
- **Invite members:** Team tab → Invite to Office N → **Share on WhatsApp**. New members enter the code in Settings → Team → Join a team, then wait for approval by their office's team leader or the overall team leader.
- **Office team leaders:** Team tab → **Invite team leader** makes a one-time code (valid 7 days), or open a member and tap **Make Office N Team Leader**.
- **Download and join page:** `https://<project-id>.web.app` offers the apps, and invite links
  (`…/join/CODE`) open LumiTrack's join screen. The app files themselves are in the public
  `lumitrack-downloads` repository (Firebase's free plan doesn't allow app files on websites); this code
  repository stays private. The build updates both and publishes `firestore.rules`, once this one-time
  setup is done:
  1. Firebase console → **Build → Hosting → Get started**, and click through to the end (nothing to install).
  2. Gear icon → **Project settings → Service accounts → Generate new private key**. A `.json` file downloads.
  3. GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**. Name:
     `FIREBASE_SERVICE_ACCOUNT`; value: the whole contents of the `.json` file. Then delete the file.
  4. Create a public repository named `lumitrack-downloads` under the same account.
  5. GitHub → your picture → **Settings → Developer settings → Personal access tokens → Fine-grained tokens →
     Generate new token**: repository access **Only select repositories → lumitrack-downloads**; permissions
     **Contents: Read and write**. Save it as the secret `DOWNLOADS_TOKEN` in this repository.
- **Check-in:** members tap **Post today's list** on Today (deadline 12 PM by default, reminder an hour before);
  they check out automatically when every task, personal and assigned, is done.
- **Team tab → Today:** each office's check-in status, progress and streak, with a WhatsApp button for anyone
  with 3 or more missed check-ins in a row. Tap someone to see their lists.
- **Team tab → Assigned:** assign a daily task or weekly goal to an office, everyone (overall leader only) or
  chosen people; see who has done it, or take it back.
- **Streaks and badges (team members):** streaks count check-outs in a row; the free day never breaks one, and
  one missed working day a week is covered by a freeze. History shows badges and each day's check-in and check-out.
- **12-week goals:** Week tab → 12 weeks. Up to 5 goals, measured by number or by steps, with weekly actions
  that appear in This week until the 12 weeks end.
- **Announcements and Upcoming:** leaders post from Team → News. Announcements show at the top of Today until
  each member taps "Got it" (leaders see who has seen them); upcoming events show under "Coming up" with
  "Add to my calendar".
- **Birthdays:** a card on Today for the whole team, with "Wish on WhatsApp" and "🎉 Celebrate"; the birthday
  person gets an 8 AM notification and sees how many people celebrated. Leaders see birthdays coming up in News.
- **Leaderboard:** opt-in from History; weekly, ranked by check-outs, then on-time check-ins, then weekly goals.
- **Weekly report:** Team → Today → Weekly report: each member's check-ins, on-time check-ins, check-outs,
  tasks and weekly goals for any week, downloadable as a spreadsheet.
- **Handing over:** the overall leader can hand the role to another member from Team settings.
- Who can do what is enforced by [`firestore.rules`](firestore.rules), not only by the app. To test the rules (needs Java):

  ```bash
  npx firebase-tools emulators:exec --only firestore --project demo-todo "npm run test:rules"
  ```
