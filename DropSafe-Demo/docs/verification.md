Manual verification checklist — Profile & Settings

1) Start the demo
- Open `index.html` in the browser (or run a static server serving the folder).
- Sign in with an existing demo account or sign up.

2) Navigate to Portal
- After sign-in, you should be redirected to `portal.html`.

3) Open Profile
- Click the profile chip (top-right) → "View profile".
- The Profile page should load with your name, age, employee ID, emergency, address.
- If a photo exists it displays; otherwise initials placeholder shown.

4) Upload & Save Photo
- Click the file picker and choose an image.
- A live preview should appear immediately under the file input.
- Click "Save profile". The header avatar (top-right) should update to the saved photo.
- Verify `localStorage` key `dropsafe_v2` contains the Base64 data under `profiles.{nurseId}.photo`.

5) Edit Profile Fields
- Change name, address, emergency contact and save. Changes should persist and update header initials if no photo.

6) Settings Page
- From profile menu, click "Settings".
- Under Notification Preferences toggle the checkboxes and click "Save settings".
- Toggle HIPAA consent checkbox and save. The values should persist under `profiles.{nurseId}.privacy.hipaaConsent`.
- Toggle the 2FA checkbox (placeholder); it will persist in `profiles.{nurseId}.security.twoFA` as a demo flag.
- Click "Sign out other sessions" to test the mock session handling.

7) Navigation & Accessibility
- When navigating between views, the top tabs highlight appropriately for main views.
- The profile and settings pages update the header title and subtitle.
- The notification and profile buttons expose appropriate `aria-expanded` and panels use `aria-hidden`.

Notes:
- Password update attempts will require provider support; this demo shows a best-effort path using the Firebase compat SDK.
- For production, move photos to cloud storage and remove Base64 storage from localStorage.
