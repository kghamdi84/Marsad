/**
 * Entry point for the Web Push dispatcher (ADR 0031), run as the last step of every workflow that can create an
 * alert, a system alert or a brief, followed by Telegram (ADR 0033) and email copies of critical alerts (ADR 0032).
 * Reads SUPABASE_URL, SUPABASE_SECRET_KEY and, when set, VAPID_PRIVATE_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,
 * RESEND_API_KEY and BRIEF_EMAIL_TO; never logs them. With PUSH_TEST=1 it sends one test message on each
 * configured channel instead.
 */
import webpush from 'web-push';
import { SITE_URL } from '@marsad/core';
import { resendSender } from './email.js';
import { runCriticalEmailJob } from './email-job.js';
import { runTelegramJob, telegramSender } from './telegram-job.js';
import type { PushSender } from './push-job.js';
import { runPushJob } from './push-job.js';
import { vapidPublicKeyFor } from './push-keys.js';
import { supabaseEmailStore, supabasePushStore } from './push-store.js';
import { supabaseStore } from './store.js';

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

const url = need('SUPABASE_URL');
const key = need('SUPABASE_SECRET_KEY');
const privateKey = process.env['VAPID_PRIVATE_KEY']?.trim() || null;
// Push services require a contact; the site address keeps any personal address out of every request.
const SUBJECT = SITE_URL;

let secretPublicKey: string | null = null;
let sender: PushSender | null = null;
if (privateKey !== null) {
  secretPublicKey = vapidPublicKeyFor(privateKey);
  const vapidDetails = { subject: SUBJECT, publicKey: secretPublicKey, privateKey };
  sender = async (d, payload, m) => {
    try {
      const r = await webpush.sendNotification(
        { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
        payload,
        { vapidDetails, TTL: m.ttlSeconds, urgency: m.urgency, timeout: 15_000 },
      );
      return { ok: r.statusCode >= 200 && r.statusCode < 300, status: r.statusCode };
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode ?? 0;
      const body = (e as { body?: string }).body;
      return {
        ok: false,
        status,
        error: (body || (e as Error).message || 'refused').slice(0, 160),
      };
    }
  };
}

const { recordRun } = supabaseStore(url, key);
const run = await runPushJob({
  store: { ...supabasePushStore(url, key), recordRun },
  sender,
  secretPublicKey,
  now: () => new Date(),
  test: process.env['PUSH_TEST'] === '1',
});
console.log(
  `${run.job}: ${run.status}, rows ${run.rows_written ?? 0}, ${run.latency_ms} ms${run.error ? `, error: ${run.error}` : ''}${run.details ? ` details: ${JSON.stringify(run.details)}` : ''}`,
);
// Telegram, the second channel (ADR 0033): the same items as push, on its own queue field.
const telegram = await runTelegramJob({
  store: { ...supabasePushStore(url, key, 'telegram'), recordRun },
  send: telegramSender(),
  now: () => new Date(),
  test: process.env['PUSH_TEST'] === '1',
});
console.log(
  `${telegram.job}: ${telegram.status}, rows ${telegram.rows_written ?? 0}${telegram.error ? `, error: ${telegram.error}` : ''} details: ${JSON.stringify(telegram.details)}`,
);

// Email copies of critical and system alerts (ADR 0032), not in the test run.
const email =
  process.env['PUSH_TEST'] === '1'
    ? null
    : await runCriticalEmailJob({
        store: { ...supabaseEmailStore(url, key), recordRun },
        send: resendSender(),
        now: () => new Date(),
      });
if (email)
  console.log(
    `${email.job}: ${email.status}, rows ${email.rows_written ?? 0}${email.error ? `, error: ${email.error}` : ''} details: ${JSON.stringify(email.details)}`,
  );
// A test run fails only when no channel works; a missing optional channel is reported above, not fatal.
const failed =
  process.env['PUSH_TEST'] === '1'
    ? run.status === 'error' && telegram.status === 'error'
    : run.status === 'error' || telegram.status === 'error' || email?.status === 'error';
if (failed) process.exitCode = 1;
