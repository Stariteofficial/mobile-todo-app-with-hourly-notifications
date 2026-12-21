# Daily Todo

A daily todo list for your Android phone and Windows PC, synced between them, with hourly reminders for unfinished tasks.

**Features:** hourly reminders with quiet hours and snooze, "Done" and "Snooze 1h" buttons on Android notifications, starred tasks, repeating tasks (every day, weekdays or chosen days), unfinished tasks carry over to the next day, drag to reorder, a progress bar for today, streaks, history, dark mode, works offline.

## One-time setup

### 1. Firebase (free; stores and syncs your list)

1. Go to <https://console.firebase.google.com>, click **Create a project**, name it e.g. `daily-todo`. You can turn Google Analytics off.
2. **Build → Authentication → Get started → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database.** Pick a location near you and choose **production mode**.
4. In Firestore, open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules), and click **Publish**. This makes sure only you can read your tasks.
5. Click the gear icon → **Project settings** → under **Your apps** click the **`</>`** (Web) icon, register an app called `Daily Todo` (no hosting needed), and copy the `firebaseConfig` values into [`src/firebase-config.ts`](src/firebase-config.ts).

### 2. Build the apps

Every push to `main` makes GitHub Actions build both apps and publish them on the repository's **Releases** page:

- `DailyTodo-1.0.N.apk`: the Android app
- `Daily Todo Setup 1.0.N.exe`: the Windows installer

## Installing

**Android:** open the Releases page on your phone (signed in to GitHub), download the `.apk` and open it. Allow "install unknown apps" for your browser when asked. Newer versions install over the old one.

After installing:
- Allow notifications when the app asks.
- In Settings, tap **Allow** next to "Exactly on the hour" so reminders aren't late.
- On Samsung, Xiaomi, OnePlus and similar phones, go to Android Settings → Apps → Daily Todo → Battery and choose **Unrestricted**, or reminders may be delayed.

**Windows:** download the `.exe` and run it. Windows SmartScreen may warn because the app isn't from the Microsoft Store: click **More info → Run anyway**. Closing the window keeps the app in the system tray so reminders continue. You can turn on **Start when I sign in to my PC** in Settings.

Create an account on one device and sign in with the same email and password on the other.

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
