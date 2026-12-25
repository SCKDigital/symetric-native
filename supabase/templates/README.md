# Sign-in email

`magic-link.html` is the email sent when someone asks to sign in or sign up.
It is sent by Supabase Auth through Resend (`smtp.resend.com`, from
`admin@symetric.app`, sender name "Symetric").

**Saving this file does not change the email.** The live copy is in the
Supabase dashboard: Authentication > Emails > Templates > Magic Link. Paste
the file's contents there, and set the subject to `Sign in to symetric`. Paste
the same into "Confirm signup" so the two can never differ.

Rules the template must keep:

- The button must use `{{ .ConfirmationURL }}`. The app signs in with PKCE and
  only accepts a `?code=` link; `{{ .TokenHash }}` links break sign-in.
- `{{ .Token }}` is the code typed into the app's "Check your email" screen
  (`signInWithEmailCode` in `src/contexts/auth-context.tsx`). It is the only
  way in for someone reading email on a different device, or whose mail
  scanner opened the link first. Don't remove it.
- "60 minutes" matches the project's OTP expiry and the app's own wording
  (`src/components/auth/auth-screen.tsx`). Change all three together.
- No images. Most mail apps block them until asked, and Gmail doesn't draw
  SVG; the mark is a table cell.
- Keep click tracking off for the sending domain in Resend. Tracking rewrites
  the link, which adds a redirect and makes sign-in emails look like phishing.
