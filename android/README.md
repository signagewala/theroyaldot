# The Royal Dot – Staff Android app

Offline-first Expo (React Native) app for Admin and Front Desk staff. It uses the same login and the same `/api/admin/*` endpoints as the web portal.

## How offline works
- Bookings fetched from the server are cached on the device (AsyncStorage); the auth token is kept in SecureStore.
- Edits (status, internal notes, extra charges, discount, advance, payment mode/UTR, admin costs) and new bookings are applied locally at once and queued.
- The queue syncs automatically when the device comes online, when the app returns to the foreground, and via **Sync now**: creates first, then edits, then a fresh pull.
- Conflicts: last edit wins per field. Edits the server rejects are shown on the list screen.
- New bookings carry a client request id, so a retried upload never creates duplicates. The server prices them on sync.

## Run
1. `cd android && npm install`
2. `npm start` and open in Expo Go, or `npm run android` with an emulator/device.
3. Sign in once while online using your site URL (must be HTTPS in production) and staff credentials.

## Build an APK
`npx eas-cli build -p android --profile preview` (requires an Expo account).

## Not yet offline
Editing event dates/spaces on existing bookings, default pricing, and staff-account management remain web-only.
