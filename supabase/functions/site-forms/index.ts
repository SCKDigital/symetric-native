import { createClient } from 'npm:@supabase/supabase-js@2';

// Receives the marketing site's two forms, the homepage waitlist and the
// /support contact form. The site is static and ships no form JavaScript, so
// these arrive as ordinary form posts and are answered with a 303 back to a
// page on the site: a thank-you on success, /form-error otherwise.
//
// Contact messages are stored (contact_messages) and emailed to our inbox via
// Resend with reply-to set to the visitor, so replying from the inbox answers
// them directly. Storing first means a failed send loses nothing.
//
// `company` is a honeypot: hidden from people, filled in by bots. A submission
// with it set gets the thank-you page and is otherwise dropped.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!;

const SITE_URL = 'https://symetric.app';
// Redirects go back to whichever of these the form was posted from, so the
// dev server's forms land on the dev server's pages.
const ALLOWED_ORIGINS = [SITE_URL, 'https://www.symetric.app', 'http://localhost:4321'];

// The mailbox itself, not the support@ alias the site publishes. support@ is
// an alias of this mailbox; on 2026-12-26 it didn't exist yet, Microsoft
// bounced the notification (550 5.4.1) and Resend then suppressed the
// address, silently dropping every later send. The primary address can't
// go missing that way.
const NOTIFY_TO = 'hello@symetric.app';
const NOTIFY_FROM = 'symetric website <website@symetric.app>';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// The reasons on the /support form, with the words the notification email
// uses. Keep in step with the form's <select> (symetric-marketing
// src/content/pages/support.md) and the contact_messages reason check.
const REASONS: Record<string, string> = {
  signin: "Can't sign in",
  support: 'App support',
  access: 'Hard to use',
  refund: 'Refund (guarantee)',
  privacy: 'Data or privacy',
  clinician: 'Clinician or researcher',
  general: 'Something else',
};

function redirect(origin: string, path: string) {
  return new Response(null, { status: 303, headers: { Location: origin + path } });
}

async function readFields(req: Request): Promise<Record<string, string>> {
  if ((req.headers.get('content-type') ?? '').includes('application/json')) {
    const body = await req.json();
    return Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v ?? '')]));
  }
  const form = await req.formData();
  const fields: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string') fields[k] = v;
  return fields;
}

Deno.serve(async (req) => {
  const requestOrigin = req.headers.get('origin') ?? '';
  const origin = ALLOWED_ORIGINS.includes(requestOrigin) ? requestOrigin : SITE_URL;

  if (req.method !== 'POST') return redirect(origin, '/');

  try {
    const fields = await readFields(req);
    const form = fields.form;
    const thanks = form === 'contact' ? '/thanks/message' : '/thanks/waitlist';

    if (fields.company) return redirect(origin, thanks);

    const email = (fields.email ?? '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) return redirect(origin, '/form-error');

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    if (form === 'waitlist') {
      // "Where did you hear about symetric?", optional and off on the site
      // until waitlist.heard exists (migration 20261226000001) and the privacy
      // policy says it's collected. Sent only when filled in, so this function
      // is safe to deploy before the column is there.
      const heard = (fields.heard ?? '').trim().slice(0, 120);
      const { error } = await supabase
        .from('waitlist')
        .upsert(heard ? { email, heard } : { email }, { onConflict: 'email', ignoreDuplicates: true });
      if (error) throw error;
      return redirect(origin, thanks);
    }

    if (form === 'contact') {
      const reason = fields.reason ?? '';
      const message = (fields.message ?? '').trim();
      if (!Object.hasOwn(REASONS, reason) || !message || message.length > 5000) {
        return redirect(origin, '/form-error');
      }
      // "Where you practise or work": optional, and only kept for the
      // clinician reason, the one the form asks it for.
      const practice = reason === 'clinician' ? (fields.practice ?? '').trim().slice(0, 200) : '';

      const { data: row, error } = await supabase
        .from('contact_messages')
        .insert(practice ? { email, reason, message, practice } : { email, reason, message })
        .select('id')
        .single();
      if (error) throw error;

      // A failed send is written on the row (notify_error), because nobody
      // reads this function's logs. Stored either way, so nothing is lost and
      // the visitor still gets the thank-you.
      let notifyError = '';
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: NOTIFY_FROM,
            to: [NOTIFY_TO],
            reply_to: email,
            subject: `Website: ${REASONS[reason]} from ${email}`,
            text:
              `${message}\n\n---\nFrom: ${email}\nReason: ${REASONS[reason]}` +
              (practice ? `\nPractises or works at: ${practice}` : '') +
              `\nMessage id: ${row.id}`,
          }),
        });
        if (!res.ok) notifyError = `Resend ${res.status}: ${(await res.text()).slice(0, 500)}`;
      } catch (err) {
        notifyError = `Send threw: ${(err as Error).message}`.slice(0, 500);
      }
      if (notifyError) {
        console.error('site-forms:', notifyError);
        const { error: noteError } = await supabase.from('contact_messages').update({ notify_error: notifyError }).eq('id', row.id);
        if (noteError) console.error('site-forms: could not record the failed send:', noteError.message);
      } else {
        const { error: noteError } = await supabase.from('contact_messages').update({ notified: true }).eq('id', row.id);
        if (noteError) console.error('site-forms: could not mark the message as notified:', noteError.message);
      }
      return redirect(origin, thanks);
    }

    return redirect(origin, '/form-error');
  } catch (err) {
    console.error('site-forms:', (err as Error).message);
    return redirect(origin, '/form-error');
  }
});
