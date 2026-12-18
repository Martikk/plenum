# Plenum Field 0.2 (2)

Native technician client for iPhone, iPad and Android. Both clients use ca.plenum.field and the Plenum API. Keep customer data and signing keys outside source control.

## Work offline

1. Sign in online, complete two-factor authentication when requested, sync and confirm the assigned job appears. Enable optional device authentication and notification permission from the jobs screen.
2. Open the assignment, review the instructions and equipment, then start travel and mark arrival. Directions open the system mapping service on Apple and Google Maps on Android. Map availability depends on the maps app. Equipment history shows up to four matches among the technician’s 500 most recent closed orders with work descriptions.
3. Start work. Stop the timer for each regular or overtime segment. Select the category manually. Hours round to hundredths, at least 0.01 hours per segment. Split shifts over 24 hours and separate payroll dates. The server uses the Vancouver start date.
4. Scan or enter a part, choose truck stock, technician purchase or an office purchase request, and enter quantity and optional CAD unit cost. Scan fills the description. The purchase request requires office processing.
5. Capture JPEGs or short video up to 12 MiB each. Add an office note if needed. Stop the timer, summarize work, obtain a customer signature if missing and confirm completion. This completes the assigned visit. Final work order closure and billing stay with the office.
6. Review pending changes. Only saved actions are durable. Refresh when connected. WorkManager and Apple background refresh are scheduled by the OS. Keep the app open for large uploads. Wait until the queue clears before signing out or removing the app. If dispatch changed an assignment, check with the office before discarding anything. Rejected changes block later actions for that order. Actions older than 31 days require office review.

## Build and release

- Apple requires Xcode with the iOS 17+ SDK and XcodeGen. In apple run `xcodegen generate`. Select the PlenumField scheme and an iPhone or iPad. For TestFlight register the App ID with Push Notifications, associate the correct Apple team and App Store Connect record, then create a new signed Release archive. Use Organizer to validate and distribute to TestFlight. ExportOptions.plist supports local App Store Connect export. An unsigned build cannot be installed on devices.
- Android requires SDK 36, JDK 21 and Gradle 8.11.1. Run `gradle :app:assembleDebug :app:assembleRelease :app:bundleRelease` in android. The release signing config reads upload.jks and pass from ~/Library/Application Support/Plenum/Field-signing on the build machine. Back up both securely. Verify the upload certificate against the Play Console app before internal testing. Without these files release builds are unsigned.
- Android Firebase build variables are FIREBASE_ID, FCM_PROJECT, FCM_SENDER and FIREBASE_API_KEY. Rebuild after configuring them. Server secrets are FCM_SERVICE_ACCOUNT (JSON), APNS_TEAM_ID, APNS_KEY_ID and APNS_PRIVATE_KEY. Set APNS_SANDBOX=true only for development. Use production APNs for TestFlight. Check delivery after changing assignments, including background and lock screen. Test logout and token rotation.
- Before submission verify store version numbers, privacy disclosures, support links, review access, camera and microphone permission handling, account lock, QR, device rotation and a full visit in airplane mode on physical devices.

## Integration tests

Use a disposable local demo API on 127.0.0.1 port 4187 with a ready, unsigned assignment for tech@plenum.demo. Reset it before each run. Put visit.local.json in apple/Tests before XcodeGen or android/app/src/androidTest/assets before building tests. Both paths are ignored. The file contains a temporary demo password under `password` and an array `items` of string-valued action dictionaries. Never use production credentials or distribute test bundles. Both tests skip without the fixture.

Use travel, arrive, start, stop (rate OT 1.5), two part entries (truck and office), two media entries (base64 JPEG and MP4) and complete (text, signer and base64 PNG image). Keys, timestamps and role are supplied by the clients. Run the PlenumField scheme tests on each simulator. On Android run `adb reverse tcp:4187 tcp:4187` and `gradle :app:connectedDebugAndroidTest` on a disposable emulator. Only debug enables local HTTP. The tests simulate an unreachable endpoint, reopen storage, check nine pending changes, reconnect and check completion after another refresh. They exercise the native store and server independently of physical peripherals.
