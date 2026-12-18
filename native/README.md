# Plenum Field 0.1

Pilot client for assigned open work orders. Use a staff account on a dedicated device. Both clients connect directly to the Plenum production API. Saving a note queues a real office follow-up. Use a separate QA environment for test data.

## Build

- Apple: run `xcodegen generate` in `apple`, open PlenumField.xcodeproj and choose an iPhone or iPad simulator. For a device, set an authorized development team and provision the bundle identifier. The pilot targets iOS 17 and later.
- Android: use Gradle 8.11.1, Android SDK 35 and JDK 21. Run `gradle :app:assembleDebug` in `android`. The debug APK is intended for internal testing.
- Server: requires the assignment feed and note endpoint in plenum-api 3929e78 or later.

## How it works

Sign in online and wait for the first refresh. The feed returns only assigned jobs, site, job description and role instructions. Jobs and queued notes survive app restarts in SQLite. The Apple app keeps the token in Keychain. The Android app encrypts the token, feed and note content with Android Keystore. A different account cannot upload pending changes.

Open a job, save a note, then check Pending. The server appends a Pending note to the work order history. A retry uses the same request UUID. A reassigned or closed job can leave an unsent note. Copy it to a safe place and resolve with dispatch before discarding. Sign out after sending all notes.

Sync runs on foreground entry and on demand. Android schedules network-constrained work after saving. Apple requests app refresh, listens for connectivity and retries on activation. OS scheduling, force quit, expired sign-in and device settings can delay delivery. Check Pending before the end of a shift.

## Acceptance before field rollout

Test on physical phones and an iPad using an isolated test company. Verify two-factor login, loss of network, restart with unsent work, reconnection, sign-in expiry, a reassignment, duplicate sends and receipt by the office. Time capture, materials, photos, signatures, native push and job completion are still web workflows. Store publication requires release signing, branding and distribution setup.
