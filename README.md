# Finova Account

A responsive account and preference center for a financial web app. The React + TypeScript client includes Firebase email/password and Google sign-in, password recovery, email verification, guarded routes, Firestore profile preferences, and cross-device dark mode.

## Working demo

With no Firebase environment variables, the app opens in **preview mode**. Use **Explore the demo → Continue with sample account** on the sign-in screen. The sample session and preferences are saved in this browser's local storage, so the profile and theme controls can be explored without creating an account. Preview mode is local to one browser and is not Firebase-backed. The financial figures in the dashboard are sample presentation data.

To run the real authentication flow, create a Firebase project and add the client configuration described below. Firebase web configuration is public client configuration; lock down access with Firebase Authentication and the included Firestore rules. Never put service account credentials in a Vite `VITE_` variable.

## Run locally

```bash
npm install
npm run dev
```

For a Firebase-backed run, copy `.env.example` to `.env.local` and fill in the web app values from Firebase Console → Project settings → General → Your apps. Restart Vite after editing the environment file.

## Firebase setup

1. Create a Firebase project and register a Web app.
2. In **Authentication → Sign-in method**, enable **Email/Password** and **Google**. Configure the Google support email and add `localhost` and your deployed hostname under **Authentication → Settings → Authorized domains**.
3. Create a **Cloud Firestore** database.
4. Copy `.env.example` to `.env.local` and set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID`.
5. Publish `firestore.rules` from Firebase Console → Firestore → Rules. Each signed-in user can read and write only `/users/{their uid}`.
6. Set the same six `VITE_FIREBASE_*` values in Vercel → Project → Settings → Environment Variables, then redeploy. Ensure the production domain is authorized in Firebase Auth.

## Features

- Email/password account creation and sign-in; account creation sends an email verification link.
- Google OAuth via Firebase's popup provider.
- Password reset email flow.
- Protected overview and profile routes; signed-out users are redirected to sign-in and then returned to the app after authentication.
- Personal profile editing (display name and email shown as the account identifier), email verification actions, security settings, and sign-out.
- Product email, market digest, security alert, and dark mode preferences stored in `/users/{uid}` in Firestore and live-synced with `onSnapshot` across devices.
- Responsive light/dark financial dashboard and account settings. If Firebase is not configured, the demo runs locally with browser storage.

## Data model

`users/{uid}` stores account profile fields and a `preferences` map:

```json
{
  "displayName": "Alex Morgan",
  "email": "alex@example.com",
  "preferences": {
    "productEmails": true,
    "marketAlerts": true,
    "securityAlerts": true,
    "darkMode": false
  },
  "updatedAt": "ISO-8601 timestamp"
}
```

Firebase requires a recent sign-in for sensitive account email changes. This UI keeps the email as the Firebase sign-in identifier and explains the reauthentication requirement if a user attempts to change it; a production email-change flow should reauthenticate and use Firebase's `verifyBeforeUpdateEmail` action.

## Build

```bash
npm run build
npm run preview
```

## Repository and deployment

- GitHub: https://github.com/irenepeidev-wq/finova-auth
- Live demo: https://finova-auth.vercel.app/ (preview mode until Firebase environment variables are configured)

The public demo uses browser storage. Configure Firebase Authentication, Firestore, and the Vercel environment variables described above to enable real accounts and cross-device preference sync.
