/*
  # A queue for scheduled Instagram posts

  ## Why

  The marketing films (scripts/data-film) are posted to Instagram as Reels on
  a schedule. Instagram's API fetches the video from a public URL and takes a
  long-lived token that has to be refreshed, so the queue, the token and the
  hosted files all need somewhere to live. See docs/instagram-scheduler.md.

  ## instagram_posts

  One row per post. `scripts/instagram/queue.mjs` writes rows as `draft`; a
  row is only ever published after someone moves it to `approved`. The
  instagram-publish edge function takes it from there:

    draft -> approved -> publishing -> published
                                    -> failed   (Instagram refused it)
                      -> missed                 (came due while the job was down)

  Nothing leaves `failed` or `missed` on its own. A public post is never
  retried without a person deciding to.

  ## instagram_account

  A single row: the Instagram user id and its long-lived access token. The
  function refreshes the token before it expires and writes it back here,
  which is why it is a row and not an Edge Function secret.

  ## Access

  RLS on with no policies, nothing granted to anon or authenticated: only the
  service role can read or write either table. Neither holds user data.

  ## Storage

  A public `marketing` bucket. Public because Instagram downloads the video
  by URL with no credentials. Only marketing files go in it.
*/

CREATE TABLE IF NOT EXISTS instagram_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  video_url TEXT NOT NULL,
  caption TEXT NOT NULL CHECK (char_length(caption) <= 2200),
  publish_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'publishing', 'published', 'failed', 'missed')),
  container_id TEXT,
  container_created_at TIMESTAMPTZ,
  media_id TEXT,
  permalink TEXT,
  published_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS instagram_posts_due
  ON instagram_posts (publish_at)
  WHERE status IN ('approved', 'publishing');

CREATE TABLE IF NOT EXISTS instagram_account (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ig_user_id TEXT NOT NULL,
  access_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ NOT NULL,
  token_refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE instagram_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE instagram_account ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON instagram_posts FROM anon, authenticated;
REVOKE ALL ON instagram_account FROM anon, authenticated;

INSERT INTO storage.buckets (id, name, public)
VALUES ('marketing', 'marketing', TRUE)
ON CONFLICT (id) DO NOTHING;
