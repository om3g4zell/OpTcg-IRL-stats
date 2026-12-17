# Recap privacy policy

Recap is a desktop extension for Chrome and Firefox that builds a yearly recap of your own Bandai TCG+ tournament history. Recap is not affiliated with Bandai.

## The short version

Your data stays in your browser. Recap has no server, no account, no analytics and no ads. Recap never sees your password. The only things that leave your browser are requests to TCG+ for your own history.

## What Recap reads

- **Your TCG+ sign-in token and display name.** The TCG+ website stores these in its own local storage after you sign in. Recap's content script reads them on www.bandai-tcg-plus.com so the extension can ask TCG+ for your history on your behalf.
- **Your TCG+ event list, event details and match history.** Recap requests these from api.bandai-tcg-plus.com, the same server the TCG+ website uses, with your token.

## What Recap keeps, and where

- **Token and display name**: in `storage.session`, which lives in memory and is cleared when you close the browser. The token is never written to disk by Recap, never logged, and never sent anywhere except api.bandai-tcg-plus.com.
- **Your recap**: in `storage.local` on your computer. For each counted event, including locals: its id, date, name, type, city, region, country, organizer, registration count, capacity, your final rank, and one letter per round (win, loss, draw or bye). Recap stores the last check time per result, page and result counts, dates, titles and reasons for filtered entries, event details for missing or unreadable histories, your selected category, display name and last sync time. Results from all available years are kept together. Previous annual snapshots may remain on this device.
- **Drop and attendance adjustments** are stored separately in `storage.local` by display name, year and event ID. Recap saves whether you attended and the last round you selected until you remove the drop or clear extension data. Adjustments stay on this device.
- **Head to head**. For rounds with one identifiable opponent, Recap stores their display name and Bandai member number locally with your round result. You can search these in My stats. CSV, PNG and PDF exports do not include opponent details. Other participants in the standings are not saved.
- **Not kept**: your password.

## What Recap sends

- **TCG+**: Recap sends requests to api.bandai-tcg-plus.com to read your own event list, event details and match history.

Recap does not sell data, use it for advertising or send it to any other service. Recap uses personal data only to provide your tournament recap, in accordance with the Chrome Web Store User Data Policy, including its Limited Use requirements.

If you choose a card background, Recap processes the image locally in memory. It does not upload it or save it in extension storage. The visible portion is included in copied and downloaded cards.

You can download a CSV, PDF or PNG, or copy a card to the clipboard. These copies may contain your display name or results. Check them before sharing. Uninstalling Recap does not erase exported files or clipboard copies.

## Permissions

- `storage`: to keep your recap and your session as described above.
- A content script on `www.bandai-tcg-plus.com`: to read the sign-in token and display name the TCG+ site already stores.
- Access to `api.bandai-tcg-plus.com`: to read your event list, event details and match history.

## Removing your data

Remove Recap in Chrome at `chrome://extensions` or use **Remove** in Firefox at `about:debugging#/runtime/this-firefox`. Temporary Firefox installs can leave data behind. For a clean test, use a separate browser profile and delete that test profile when finished. Signing out of TCG+ does not clear saved results. Use a separate browser profile for each player. Closing the browser clears the stored session token.

## Contact

Use the project’s GitHub Issues page for general questions. Issues are public. Never include sign-in details, personal results, or unredacted screenshots.
