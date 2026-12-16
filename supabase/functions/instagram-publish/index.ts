// supabase/functions/instagram-publish/index.ts
// Cron-triggered. Publishes approved rows of instagram_posts as Reels once
// their publish_at has passed. Process and setup: docs/instagram-scheduler.md.
//
// Instagram publishes in two steps: create a "container" (it downloads the
// video from video_url and processes it), then publish the container once it
// reports FINISHED. Processing can outlast one run, so the container id is
// stored on the row and a later run picks it up. One post per run.
//
// Rules this function keeps:
//   - Only rows a person moved to `approved` are ever published.
//   - A failure is recorded and left. Nothing public is retried on its own.
//   - A post that came due more than MISSED_AFTER_MS ago is marked `missed`
//     instead of published, so an outage can't end in a burst of old posts.
//
// Required secrets:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — injected automatically
//   CRON_SECRET — must match the Authorization header sent by the pg_cron job
// The Instagram token is not a secret here: it lives in instagram_account so
// this function can refresh it and write it back.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const GRAPH = 'https://graph.instagram.com/v27.0';

const MISSED_AFTER_MS = 12 * 60 * 60 * 1000;
// Instagram discards an unpublished container after 24 hours; one still
// processing after an hour is not going to finish.
const CONTAINER_GIVE_UP_MS = 60 * 60 * 1000;
// Wait for processing inside the run that created the container, so a short
// film usually goes out at its slot instead of one cron interval later.
const POLL_INTERVAL_MS = 10_000;
const POLL_ATTEMPTS = 5;
// Tokens last 60 days. Refresh with two weeks in hand; Instagram refuses to
// refresh one younger than 24 hours.
const REFRESH_WITHIN_MS = 14 * 24 * 60 * 60 * 1000;
const REFRESH_MIN_AGE_MS = 24 * 60 * 60 * 1000;

interface Post {
  id: string;
  slug: string;
  video_url: string;
  caption: string;
  publish_at: string;
  container_id: string | null;
  container_created_at: string | null;
}

interface Account {
  ig_user_id: string;
  access_token: string;
  token_expires_at: string;
  token_refreshed_at: string;
}

async function graph(
  method: 'GET' | 'POST',
  path: string,
  params: Record<string, string>,
  token: string,
): Promise<Record<string, unknown>> {
  const body = new URLSearchParams({ ...params, access_token: token });
  const res =
    method === 'GET'
      ? await fetch(`${GRAPH}${path}?${body}`)
      : await fetch(`${GRAPH}${path}`, { method: 'POST', body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new Error(`Instagram ${res.status}: ${e.message ?? 'no error body'} (code ${e.code ?? '?'})`);
  }
  return json;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function refreshTokenIfDue(supabase: SupabaseClient, account: Account): Promise<string> {
  const now = Date.now();
  const expiresIn = new Date(account.token_expires_at).getTime() - now;
  const age = now - new Date(account.token_refreshed_at).getTime();
  if (expiresIn > REFRESH_WITHIN_MS || age < REFRESH_MIN_AGE_MS) return account.access_token;

  try {
    // The refresh endpoint is unversioned.
    const res = await fetch(
      `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
        grant_type: 'ig_refresh_token',
        access_token: account.access_token,
      })}`,
    );
    const json = await res.json();
    if (!res.ok || !json.access_token) throw new Error(json.error?.message ?? `status ${res.status}`);
    const { error } = await supabase
      .from('instagram_account')
      .update({
        access_token: json.access_token,
        token_expires_at: new Date(now + json.expires_in * 1000).toISOString(),
        token_refreshed_at: new Date(now).toISOString(),
      })
      .eq('id', 1);
    if (error) throw error;
    console.log('[instagram-publish] token refreshed');
    return json.access_token;
  } catch (err) {
    // The old token still works until it expires, so carry on with it.
    console.error('[instagram-publish] token refresh failed:', (err as Error).message);
    return account.access_token;
  }
}

async function fail(supabase: SupabaseClient, post: Post, message: string) {
  console.error(`[instagram-publish] ${post.slug} failed: ${message}`);
  await supabase.from('instagram_posts').update({ status: 'failed', error: message }).eq('id', post.id);
}

async function markPublished(supabase: SupabaseClient, post: Post, mediaId: string | null, token: string) {
  let permalink: string | null = null;
  if (mediaId) {
    try {
      permalink = (await graph('GET', `/${mediaId}`, { fields: 'permalink' }, token)).permalink as string;
    } catch {
      // The post is out; a missing link is not worth failing the row over.
    }
  }
  const { error } = await supabase
    .from('instagram_posts')
    .update({
      status: 'published',
      media_id: mediaId,
      permalink,
      published_at: new Date().toISOString(),
      error: null,
    })
    .eq('id', post.id);
  if (error) console.error(`[instagram-publish] ${post.slug} published but row not updated:`, error.message);
  console.log(`[instagram-publish] ${post.slug} published ${permalink ?? ''}`);
}

// Looks at a row's container and publishes it if it is ready. Returns what
// happened, 'waiting' meaning Instagram is still processing the video.
async function advance(
  supabase: SupabaseClient,
  post: Post,
  account: Account,
  token: string,
): Promise<'published' | 'failed' | 'waiting'> {
  const { status_code } = await graph('GET', `/${post.container_id}`, { fields: 'status_code' }, token);

  if (status_code === 'FINISHED') {
    const { id } = await graph('POST', `/${account.ig_user_id}/media_publish`, { creation_id: post.container_id! }, token);
    await markPublished(supabase, post, id as string, token);
    return 'published';
  }
  // A run that published but died before recording it lands here next time.
  if (status_code === 'PUBLISHED') {
    await markPublished(supabase, post, null, token);
    return 'published';
  }
  if (status_code === 'ERROR' || status_code === 'EXPIRED') {
    await fail(supabase, post, `container ${status_code}`);
    return 'failed';
  }
  const age = Date.now() - new Date(post.container_created_at ?? 0).getTime();
  if (age > CONTAINER_GIVE_UP_MS) {
    await fail(supabase, post, `container still ${status_code} after an hour`);
    return 'failed';
  }
  return 'waiting';
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('CRON_SECRET');
  const incomingToken = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!cronSecret || !incomingToken || incomingToken !== cronSecret) {
    console.error('[instagram-publish] Unauthorized request rejected');
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const reply = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  try {
    const { data: account, error: accountError } = await supabase
      .from('instagram_account')
      .select('*')
      .eq('id', 1)
      .maybeSingle<Account>();
    if (accountError) throw accountError;
    if (!account) return reply({ result: 'no account connected' });

    const token = await refreshTokenIfDue(supabase, account);
    const cols = 'id, slug, video_url, caption, publish_at, container_id, container_created_at';

    // A post already in flight comes first, and blocks the next one.
    const { data: inFlight, error: inFlightError } = await supabase
      .from('instagram_posts')
      .select(cols)
      .eq('status', 'publishing')
      .order('publish_at')
      .limit(1)
      .maybeSingle<Post>();
    if (inFlightError) throw inFlightError;

    if (inFlight) {
      if (!inFlight.container_id) {
        // Claimed, but the run died before a container existed. Whether
        // Instagram received anything is unknown, so leave it for a person.
        await fail(supabase, inFlight, 'claimed but no container was recorded');
        return reply({ result: 'failed', slug: inFlight.slug });
      }
      try {
        return reply({ result: await advance(supabase, inFlight, account, token), slug: inFlight.slug });
      } catch (err) {
        await fail(supabase, inFlight, (err as Error).message);
        return reply({ result: 'failed', slug: inFlight.slug });
      }
    }

    const now = new Date();
    const { error: missedError } = await supabase
      .from('instagram_posts')
      .update({ status: 'missed', error: 'came due while the publisher was not running' })
      .eq('status', 'approved')
      .lt('publish_at', new Date(now.getTime() - MISSED_AFTER_MS).toISOString());
    if (missedError) throw missedError;

    const { data: due, error: dueError } = await supabase
      .from('instagram_posts')
      .select(cols)
      .eq('status', 'approved')
      .lte('publish_at', now.toISOString())
      .order('publish_at')
      .limit(1)
      .maybeSingle<Post>();
    if (dueError) throw dueError;
    if (!due) return reply({ result: 'nothing due' });

    // Claim it. The status check makes two overlapping runs safe: only one
    // update finds the row still approved.
    const { data: claimed, error: claimError } = await supabase
      .from('instagram_posts')
      .update({ status: 'publishing' })
      .eq('id', due.id)
      .eq('status', 'approved')
      .select(cols)
      .maybeSingle<Post>();
    if (claimError) throw claimError;
    if (!claimed) return reply({ result: 'claimed elsewhere', slug: due.slug });

    try {
      const { id: containerId } = await graph(
        'POST',
        `/${account.ig_user_id}/media`,
        { media_type: 'REELS', video_url: claimed.video_url, caption: claimed.caption },
        token,
      );
      claimed.container_id = containerId as string;
      claimed.container_created_at = now.toISOString();
      const { error } = await supabase
        .from('instagram_posts')
        .update({ container_id: claimed.container_id, container_created_at: claimed.container_created_at })
        .eq('id', claimed.id);
      if (error) throw new Error(`container ${containerId} created but not recorded: ${error.message}`);

      for (let i = 0; i < POLL_ATTEMPTS; i++) {
        await sleep(POLL_INTERVAL_MS);
        const result = await advance(supabase, claimed, account, token);
        if (result !== 'waiting') return reply({ result, slug: claimed.slug });
      }
      return reply({ result: 'waiting', slug: claimed.slug });
    } catch (err) {
      await fail(supabase, claimed, (err as Error).message);
      return reply({ result: 'failed', slug: claimed.slug });
    }
  } catch (err) {
    console.error('[instagram-publish] run failed:', err);
    return reply({ error: (err as Error).message }, 500);
  }
});
