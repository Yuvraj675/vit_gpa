# VIT GPA

Open index.html to calculate semester GPA, include previous credits in cumulative CGPA, or plan a target average. Use Worksheet tools for JSON backups and bulk grading. Changes save on this device. Ctrl/Cmd+Enter calculates and Ctrl/Cmd+Shift+C opens the clear confirmation.

## Optional cloud sync

Enable Supabase email/password authentication and run supabase-setup.sql. On older installations, back up and reconcile duplicate user records before creating the unique index. Check using:

    SELECT user_id, count(*) FROM public.user_gpa_data GROUP BY user_id HAVING count(*) > 1;

For local development copy .env.example to .env.js and supply the URL and public anon key. On Netlify set SUPABASE_URL and SUPABASE_ANON_KEY. Use only the public browser key. Each account keeps a separate local worksheet. Retry sync after connectivity returns.

## Development

Install Node.js, npm and Python 3. Run npm ci, npx playwright install chromium and npm test. Playwright starts the static server. Run bash generate-env.sh to build the Netlify publish directory.

Password reset emails return to the calculator URL. Add each deployed calculator URL to the Supabase Auth redirect allowlist. For local recovery testing, also allow http://127.0.0.1:8000/.
