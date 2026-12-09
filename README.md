# Daily Cards
PWA + Firebase Authentication + Cloud Firestore.
Project: daily-cards-8fe0b.

First setup: enable Google sign-in, create the default Firestore database in production mode, and create the default Hosting site. Register a web app if needed. Run `npx firebase-tools login`, `npx firebase-tools deploy --only hosting,firestore`, and `npx firebase-tools init hosting:github` in the repository. Commit the generated workflow to main. Never commit service-account credentials. Cloud storage is limited to 850 KB per account snapshot; use JSON backup for larger data.