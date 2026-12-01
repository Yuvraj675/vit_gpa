# VIT GPA calculator repair plan

The app is a static calculator with an optional Supabase account. Students enter subjects, credits and grades, optionally supply their previous CGPA and credits, and calculate semester and cumulative averages. The same worksheet can be saved locally, exported, imported or synchronized. The highest-impact defects occur when those paths disagree about which worksheet is current.

## 1. Establish a reproducible test baseline

The package test script exits with an error, Playwright expects an externally started server on port 54928, and both suites hard-code that address. Several tests call page functions or reproduce handlers inside the test. The fresh-user tests also depend on a particular student's example transcript.

- Wire npm test to Playwright, configure a local static server through webServer, and navigate using the configured base URL. Keep the local-only suite independent of the Supabase CDN. Replace fixed sleeps with observable assertions.
- Move example data to fixtures. Test through visible controls, including Calculate, Add, Clear and the keyboard shortcuts. Introduce regression cases alongside each repair below.
- **Acceptance:** From a clean checkout with dependencies and the Playwright browser installed, one command starts the server and runs the suite. Removing a production click handler fails its corresponding test.

## 2. Make the local worksheet reliable

In index.html, credit and grade changes update totals but do not call saveChoices. Manual Add also skips saving. Clear removes the choices and timestamp but leaves gpaResults, which loadResults can restore over a cleared worksheet. A first visit silently loads 12 example subjects and a previous CGPA of 9.59. Malformed saved choices can abort initialization.

- Introduce a versioned worksheet containing subjects and one prior-results record. Route all edits, including bulk actions and row additions, through one update path. Read the current array format and preserve legitimate zeroes and fractional credits. Recover gracefully from corrupt or unavailable storage and indicate when edits cannot be saved.
- Start fresh users with empty inputs. Keep Calculate explicit. Invalidate the displayed result whenever calculation inputs change and restore results only when they belong to the loaded inputs. Make Clear reset the entire worksheet and calculated result together.
- **Acceptance:** Change only a grade and reload, then change only credits and reload. Both edits survive. Calculate, clear, and reload shows empty inputs and no prior result. A legacy worksheet restores with identical values. Corrupt storage still allows a new calculation.

## 3. Align calculations, validation and displayed credits

updateCredits counts a course as soon as it has credits. The GPA calculations silently skip it until it has a grade. Previous-results fields strip characters and use parseFloat, so malformed decimals can be accepted as a different value. A missing prior CGPA with positive prior credits silently contributes zero grade points.

- Use one calculation function over validated data. Ignore completely empty rows, identify unfinished courses, and explain what must be completed before calculating. Treat prior CGPA and credits as an optional pair. Validate finite values, CGPA from 0 through 10, and nonnegative credits. Preserve F as a valid zero-point grade. Distinguish an empty result from an earned 0.00.
- Keep full precision until display. Cover a 3-credit A and a 1.5-credit F: 27 grade points over 4.5 credits gives 6.00 semester GPA. Adding 10 previous credits at 8.00 gives 107 / 14.5, or 7.38 overall.
- **Acceptance:** The displayed calculation credits match its denominator for the semester. Empty, incomplete, all-F and malformed prior-input cases each have an explicit tested outcome.

## 4. Make imports atomic and backward compatible

Import listeners are registered twice. applyState clears the live form before checking each row, accepts empty and oversized arrays, and silently ignores non-array input. A malformed later row can leave the visible worksheet partially replaced.

- Use a single file handler and share the worksheet decoder with local and cloud loading. Validate the entire candidate in memory, enforce supported credit/grade values and the 20-row limit, then replace the worksheet once. Preserve the current worksheet and provide a specific error on rejection. Release the export object URL and allow the same file to be selected again.
- **Acceptance:** Round-trip both a new export and a legacy array containing a fractional-credit F. Reject an invalid middle row, wrong top-level type and 21-row file without changing displayed data, stored data or pending sync.

## 5. Repair account sync before relying on it

The SQL creates a nonunique user_id index, while pushToCloud uses user_id as its upsert conflict target. Push ignores returned errors and displays “Synced.” Sign-in starts a forced pull and a push concurrently. Pull stores an ISO timestamp that the next comparison reads with parseInt, reducing it to the year. The local cache is shared across accounts.

- First ship a database migration. Inspect duplicate user IDs, preserve their snapshots for recovery, resolve duplicates deterministically, then enforce uniqueness on user_id while preserving row-level policies. Verify the migration against both fresh and previously populated databases.
- Build sync on the validated worksheet model. Resolve the authenticated session and initial pull before allowing writes. Distinguish a missing cloud row from a failed read. Offer an explicit choice when an existing local draft and cloud copy diverge. Scope caches and pending operations by account and keep guest drafts recoverable.
- Serialize writes, consolidate immediate and debounced saves, and protect updates using a server revision checked at write time. Preserve dirty changes across failures and retries. Surface returned errors and only acknowledge a confirmed write. Handle email-confirmation signup without a session, session expiry, and sign-out during pending work.
- **Acceptance:** Test first upload, two-device restore, simultaneous edits, delayed responses, offline editing and retry, account switching, and confirmation-required signup. A failed push never reports success. A stale device cannot silently overwrite a newer revision. Verify ownership isolation using two staging accounts before rollout.

## 6. Finish accessibility, packaging and documentation

- Give dynamic subject controls row-specific accessible names. Replace the click-only sign-in span with a button. Use accessible dialogs with initial focus, Escape, contained tab navigation and focus restoration. Announce calculation and sync outcomes. Show a sign-in action only when auth is configured and keep sign-out reachable when a signed-in user's sync fails.
- Exercise both themes and narrow screens with real input. Verify students can add, edit, delete, calculate, import and sign in by keyboard, and can identify errors without color.
- Replace the build script's broad top-level file copy with an explicit publish list. The current rule includes index.html.bak, SQL, package metadata and test configuration. Load the optional sync SDK only for configured deployments and pin its version. Preserve the documented local entry point when extracting calculation, persistence and sync code.
- Update README claims about anonymous authentication, copy results, progress bar and color thresholds to match the shipped product. Document the actual email/password flow, optional configuration, migration and test command.
- **Acceptance:** Inspect the built dist manifest, smoke-test local-only and configured builds, and follow the README from a clean checkout.

## Verification scope

This plan is based on inspection of the application, both test suites, package scripts, schema, deployment configuration and README. Running npm test confirmed the placeholder exits with status 1. Browser behavior and the deployed database were not verified. The database migration should be based on the actual deployed schema and row counts.
