# Usman General Store POS

Point-of-sale for Usman General Store, Bara Bazar, Peshawar. English, Urdu and Pashto (Nastaliq). Static site, no build step.

## Run locally
    cd public && python3 -m http.server 8000   # open http://localhost:8000

## First login
Owner PIN **1234**, Cashier PIN **0000**. Change both in Settings -> Staff immediately.

## Deploy: GitHub then Netlify
1. Create a GitHub account, then a new EMPTY repository (e.g. `usman-general-store-pos`; no README or license).
2. In this folder run:
       git init
       git add .
       git commit -m "Initial POS"
       git branch -M main
       git remote add origin https://github.com/YOUR-NAME/usman-general-store-pos.git
       git push -u origin main
   (Sign in via GitHub Desktop, `gh auth login`, or a personal access token.)
3. At netlify.com sign up with GitHub -> Add new site -> Import an existing project -> GitHub -> pick the repo.
4. Build command: leave empty. Publish directory: `public` (also set in `netlify.toml`). Click Deploy.
5. Site configuration -> Change site name, or add a custom domain. HTTPS is automatic.
6. Updates: edit, commit, push; Netlify redeploys. If old files stick, bump `VERSION` in `public/sw.js`.

## Important limits
- Data is stored in each browser (localStorage). No sync between devices; back up from Settings regularly.
- Roles hide screens and data in the UI, but they are NOT secure against someone using browser dev tools on the same device. Truly confidential owner data needs a backend (e.g. Supabase with row-level security).
- Urdu/Pashto wording should be reviewed by a native speaker.
