# MealSwipe v1.1 — Smart Receipt Scanner Foundation

## Run

```bash
npm install
npx expo start --tunnel --clear
```

Open the QR code with Expo Go.

## Test the scanner

1. Open **Expenses**.
2. Tap **Photograph receipt** or **Choose from photos**.
3. Select any clear receipt photo.
4. The local demo recognizer fills a realistic receipt result.
5. Review and edit the store, total, and every item.
6. Turn **Add to pantry** on or off for each item.
7. Tap **Confirm and save**.
8. Check **Pantry** and **Expenses** to verify both were updated.

## AI status

The complete camera → processing → review → pantry/expense save workflow works locally. The recognizer currently returns safe demo data. Production receipt recognition requires a secure server endpoint so an AI provider key is never stored in the mobile app. The service boundary is `src/services/receiptRecognition.ts`, so the live backend can replace the demo without redesigning the app.
