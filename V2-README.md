# Daily Cards 2.0 — development branch

The live v1 site remains unchanged. The preview is at /v2/ on the Firebase preview channel. Preview hosts intentionally disable production authentication and cloud migration, and use an isolated IndexedDB guest store. No paid Firebase plan or AI API is introduced.

## Build
```
npm install
npm run build
python3 -m http.server 4173 --directory public
```
Open /v2/. PDF.js is vendored at build time; document processing is local.

## Data safety
The v2 storage model migrates v1 cards, IDs, ratings, folders, empty decks, events, and images without changing the legacy source. A v2 manifest and changed chunks are committed in a transaction. Legacy writes are blocked only after v2 migration commits. The source is archived locally and stays in the legacy Firestore document. Rules must be deployed and tested before activating the production route. The browser keeps local changes on sync failures. Cloud limit is currently 64 MiB per account and 6 MiB changed data per atomic sync; this is a conservative app guard, not a guarantee of available project-wide free quota. Full PDF files are retained in local IndexedDB; rendered images are lossless PNGs, and cropped originals are separately referenced. The preview never writes production cloud data.

## Validation
Model and Playwright browser regression tests run on the development branch. The Firestore emulator workflow uses a demo project, not production credentials. Manual iOS testing, real account cutover and quota usage review are required before release. No automatic production deployment from this branch.

The retired v1 web application and its public assets are no longer served. Historical user records remain available to the v2 migration code and are not deleted. A conflicting unsynced device record is backed up before the user can choose the current server record.
