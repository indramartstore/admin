INDRA MART ADMIN PANEL - SETUP GUIDE

Files:
- index.html       Admin login and dashboard
- admin.css        Admin panel design
- admin.js         Admin panel functions
- config.js        Supabase URL and publishable key
- SUPABASE_SETUP.sql Database tables, RLS policies, product image bucket
- README-HINDI.txt This guide

IMPORTANT:
This package is a starter admin panel. It is NOT live/connected until you complete the steps below.
The customer website's current config.js used a DIFFERENT Supabase project (hggwsemozzuuqgedymys).
This package is configured for the NEW project ioedaeyumixrarymhwjc. Do not mix the two projects.

STEP 1 - Upload to GitHub
1. Open https://github.com/indramartstore/admin
2. Upload all package files to the repository root (not the ZIP itself).
3. Commit the changes.

STEP 2 - Enable GitHub Pages
1. Repository > Settings > Pages
2. Source: Deploy from a branch
3. Branch: main, folder: / (root)
4. Save. Wait for GitHub Pages to publish.
Admin site should be https://indramartstore.github.io/admin/

STEP 3 - Supabase database setup
1. Open the NEW project: https://supabase.com/dashboard/project/ioedaeyumixrarymhwjc
2. Open SQL Editor > New query.
3. Open SUPABASE_SETUP.sql, copy all SQL, paste into SQL Editor and Run.
4. This creates initial tables and security policies. Review before running.

STEP 4 - Create your admin login
1. Supabase > Authentication > Users > Add user.
2. Create an email/password for yourself.
3. Copy the new user's UUID.
4. In SQL Editor run the final INSERT statement shown at the bottom of SUPABASE_SETUP.sql, replacing PASTE_AUTH_USER_UUID_HERE with your UUID.
5. Do not share your password, OTP, UUID credentials, or secret keys in chat.

STEP 5 - Configure browser key
1. Supabase > Project Settings > API Keys.
2. Copy the Publishable key (starts sb_publishable_...).
3. Open config.js in GitHub and replace PASTE_NEW_PROJECT_PUBLISHABLE_KEY_HERE.
4. The project URL is already set to https://ioedaeyumixrarymhwjc.supabase.co.
5. NEVER use sb_secret_... or service_role key in config.js.

IMPORTANT CUSTOMER WEBSITE NOTE
The Customer website must also be changed to the new Supabase project and its code must use the same products/categories/orders/store_controls schema. The Admin panel ZIP does not automatically change the customer website. Do not remove the old admin files from the online repository until the new admin has been tested. After the new admin works, remove admin.html, admin.js, admin.css from the online repository so the customer-facing site has no admin page entry point.

SECURITY NOTE
RLS policies are included. Customer order inserts are allowed for guest checkout; admin-only reads/updates are restricted. Before launch, the order submission flow should be tested and validated to prevent fake/invalid orders. Use only a publishable key in public GitHub files.
