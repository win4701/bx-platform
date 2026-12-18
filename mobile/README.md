# Bloxio Mobile

Expo React Native application targeting iOS, Android and tablets. Strict TypeScript, Arabic/English locale initialization, platform secure session storage, REST repositories, idempotency headers and Socket.IO reconnection.

## Configuration
Set `EXPO_PUBLIC_API_URL` to the deployed API origin and optionally `EXPO_PUBLIC_WS_URL`. No payment provider keys, private API keys, signing secrets or webhook signatures are included in the app. Replace the EAS project ID in `app.json` before cloud builds.

## Verified backend gaps
The supplied archive does not include a `mobile/` directory. The inspected backend route aggregator mounts `/auth`, `/wallet`, `/trade`, `/market`, `/payments`, `/mining`, `/casino`, `/airdrop`, `/notifications` and `/admin`. It does not currently expose `GET /config/features` or `DELETE /auth/account`. The client fails closed for casino, mining and airdrop when feature retrieval fails; the server must implement a mobile-safe flags endpoint before any of these features can be enabled. Implement a verified account-erasure endpoint, including data deletion/anonymization and confirmation, before the delete flow can succeed. Confirm WebSocket auth and notification read route compatibility with the deployed backend.

## Legal release gate
Legal screens are baseline disclosure content only. The production operator's legal identity, contact, jurisdiction, lawful bases, processors, cross-border transfers, retention schedule, regional rights, governing law, fees and dispute process must be completed and reviewed by qualified counsel before store submission.

## Commands
```sh
cd mobile
npm install
npx expo install --check
npm run typecheck
npm test -- --passWithNoTests
npx expo-doctor
npx expo start
```
