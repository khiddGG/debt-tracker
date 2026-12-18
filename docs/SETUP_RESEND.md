# Resend Setup

1. Create a Resend account and verify your sending domain (or use the onboarding sender for testing).
2. Create an API key.
3. Set environment variables:
   - `RESEND_API_KEY` = your API key
   - `NOTIFICATION_EMAIL` = recipient (owner) email
   - `RESEND_FROM_EMAIL` = verified sender, e.g. `Finance Tracker <notifications@yourdomain.com>` (optional; defaults to Resend onboarding sender for testing only)
4. Use Settings > "Send Test Email" to confirm delivery.
5. Notification logs are stored in `notification_logs` and visible in Settings.

Notes:
- Emails are plain, professional HTML/text with no images/emojis/icons.
- All sending is server-side.
