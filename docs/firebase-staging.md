# Firebase rehearsal · 2026-12-26

Use synthetic records only. The Netlify preview is a static review build until a dedicated Firebase project is connected. Do not use the live project or publish live rules.

## Local isolated exercise

After npm ci, use Java 21 and Node 24. Start a fresh run with:

    npx firebase emulators:start --only auth,firestore --project demo-graduation-morocco

In another local terminal in the same network namespace:

    export GCLOUD_PROJECT=demo-graduation-morocco
    export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
    export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
    export NEXT_PUBLIC_STORE_ENV=demo
    node scripts/seed-demo.mjs
    npm run build
    npm start -- -H 127.0.0.1

Run the seed once per empty emulator. Credentials are disposable and printed only on interactive terminals. Visit /admin/login and /order. Choose pickup and use fictional details. Confirm one rental slot per day and two sale units. Stop both processes to discard the session. No external uploads.

## Hosted staging gates

Use only a new project ending in -staging with email/password authentication and isolated Firestore. Install web rules and indexes there, verify users/{uid} for the test administrator, and provision synthetic settings and products. Never import live customers. Set NEXT_PUBLIC_STORE_ENV=staging, NEXT_PUBLIC_STAGE_PROJECT_ID, NEXT_PUBLIC_STAGE_API_KEY, NEXT_PUBLIC_STAGE_APP_ID and NEXT_PUBLIC_SITE_URL at build time. Use only a staging web app registration. Set STAGE_SERVICE_ACCOUNT_JSON only in the protected server runtime. Never copy production credentials into previews or commit credentials. Restrict the staging service account to this project and limit access to the test team. Rebuild the full Next.js site only after verifying configuration. Test each role before use.

Regression: existing GM references in orders or order_tracking can precede the counter. The order transaction now checks both collections before assigning a number, skips occupied references and stops for manual reconciliation after 32 collisions. Test this with an existing order, an orphan tracking row, simultaneous submissions and a replay.
