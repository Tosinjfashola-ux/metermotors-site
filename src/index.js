// Meter Motors website Worker.
// Serves the static site from /public and handles POST /api/request,
// emailing each form submission to the inbox set in wrangler.jsonc (send_email binding).
import { EmailMessage } from "cloudflare:email";

const FROM = "website@metermotors.com";
const FROM_NAME = "Meter Motors website";
const MAX_LEN = 6000;

const clean = (v, n = 300) => String(v ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, n);
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

function b64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const encWord = s => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap = s => s.replace(/.{1,76}/g, "$&\r\n");

async function handleRequest(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let d;
  try {
    const raw = await request.text();
    if (raw.length > MAX_LEN * 2) return json({ ok: false, error: "Too large" }, 413);
    d = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "Bad request" }, 400);
  }
  // Spam trap: real visitors never fill the hidden "website" field
  if (d.website) return json({ ok: true });

  const name = clean(d.name, 120);
  const phone = clean(d.phone, 60);
  const ref = clean(d.ref, 20) || "MM-" + Date.now().toString(36).slice(-5).toUpperCase();
  const car = clean(d.car, 120);
  const email = clean(d.email, 200);
  const message = String(d.message ?? "").slice(0, MAX_LEN);
  if (!name || phone.replace(/\D/g, "").length < 7 || !message) return json({ ok: false, error: "Missing details" }, 400);

  const kind = ["call", "reserve"].includes(d.kind) ? d.kind : "car";
  const callWhen = clean(d.when, 160);
  const replyTo = /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(email) ? email : "";
  const subject = kind === "call"
    ? `Call request ${ref} from ${name}${callWhen ? " · " + callWhen : ""}`
    : kind === "reserve"
      ? `Reservation ${ref} from ${name}${car ? " · " + car : ""}`
      : `New car request ${ref} from ${name}${car && car !== "Not decided yet" ? " · " + car : ""}`;
  const when = new Date().toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" });
  const body = [
    message,
    "",
    "----",
    `Sent from the form on metermotors.com, ${when} (US Eastern).`,
    replyTo ? "Reply to this email to respond to the customer directly." : "No email address provided: please reply by phone or WhatsApp.",
  ].join("\n");

  const headers = [
    `From: ${encWord(FROM_NAME)} <${FROM}>`,
    `To: <${env.INBOX_ADDRESS}>`,
    replyTo ? `Reply-To: ${encWord(name)} <${replyTo}>` : "",
    `Subject: ${encWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${ref.toLowerCase()}.${Date.now()}@metermotors.com>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ].filter(Boolean);
  const raw = headers.join("\r\n") + "\r\n\r\n" + wrap(b64(body));

  try {
    await env.INBOX.send(new EmailMessage(FROM, env.INBOX_ADDRESS, raw));
  } catch (e) {
    console.error("send failed", e && e.message);
    return json({ ok: false, error: "Could not send" }, 502);
  }
  return json({ ok: true, ref });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/request") return handleRequest(request, env);
    return env.ASSETS.fetch(request);
  },
};
