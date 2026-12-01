# VIT GPA Calculator

Calculate a credit-weighted semester GPA, estimate your updated CGPA, or find the semester GPA you need to reach a target. The calculator works without an account and saves grades in your browser. Supabase sign-in is optional for syncing across devices.

[Open the calculator](https://vit-gpa.netlify.app/)

![VIT GPA Calculator in dark mode with sample subjects, GPA results, and an open target planner](docs/calculator.png)

## Using the calculator

1. Select **Credits** and a **Grade** for each subject. Subject names are optional. Fully empty rows are skipped, and partially filled rows need a credit and grade before you can calculate. An F counts as zero grade points.
2. To include past semesters, enter both **Previous CGPA** and **Completed Credits**. Leave both blank to calculate this semester alone.
3. Select **Calculate GPA**. You can also use **Ctrl+Enter** or **Cmd+Enter**.
4. To work backward from a goal, open **Plan a target CGPA**. Enter the desired overall CGPA and your planned credits. **Use subject credits** links the field to the total credits in the worksheet, including courses that still lack a grade.

Use **Apply grade** to set grades in bulk. Use **Export JSON** to download a backup and **Import JSON** to load one. Import replaces the current worksheet. **Clear All** opens a confirmation before removing subjects and previous results.

Semester GPA is the sum of credits multiplied by grade points, divided by graded credits. Overall CGPA combines the semester's grade points with previous CGPA multiplied by completed credits, then divides by the combined credits.

## Run locally

Serve the repository with Python 3 and open [http://127.0.0.1:8000/](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## Optional Supabase sync

1. Enable email/password authentication in your Supabase project and run [supabase-setup.sql](supabase-setup.sql) in its SQL editor. For an existing installation, back up and reconcile any duplicate rows per user before applying the unique index.
2. Copy [.env.example](.env.example) to `.env.js` and enter the project URL and public browser key. The browser configuration is public. Keep service-role and secret keys out of it.
3. Set the hosted calculator as the Supabase Auth **Site URL** and add each calculator URL to the redirect allowlist. For local password-reset testing, allow `http://127.0.0.1:8000/` as well.

Signing in loads the account worksheet. If the device and cloud versions conflict, the app asks which copy to keep. Signing out keeps the current grades on that device. **Forgot password?** sends an email link back to the calculator URL that requested it.

## Deploy and test

Netlify uses [netlify.toml](netlify.toml) to run the build and publish `dist/`. To enable cloud sync there, configure `SUPABASE_URL` and `SUPABASE_ANON_KEY` in Netlify.

With Node.js, npm, and Python 3 installed, run:

```sh
npm ci
npx playwright install chromium
npm test
bash generate-env.sh
```

Playwright starts its own local server. The suite covers worksheet calculation, persistence, imports and exports, mobile controls, and simulated authentication flows.
