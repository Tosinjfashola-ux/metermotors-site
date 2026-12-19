// Shareable car pages: /car/<ref> (for example /car/MM-395FFE).
// Each page is built from the same entry in /inventory.json that the Inventory page uses,
// so the details, photos and price always match the listing. Link previews (WhatsApp,
// iMessage, Instagram, X) read the title, price and first photo from the tags in <head>.

const RATE = 0.06;          // site price = listed price + 6% (same as INV.rate in index.html)
// estimated shipping to Nigeria (same as INV in index.html): $3,000 for these makes, $1,700 for the rest
const EXOTIC = ["Lamborghini", "Ferrari", "McLaren", "Rolls-Royce"];
const makeKey = m => String(m || "").toLowerCase().replace(/[^a-z]/g, "");
const shipOf = c => (EXOTIC.map(makeKey).includes(makeKey(c.make)) ? 3000 : 1700);
const WHATSAPP = "2348085283193";
const WHATSAPP_LABEL = "+234 808 528 3193";
const PHONE = "+1 434 310 4039";
const EMAIL = "hello@metermotors.com";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = n => "$" + Math.round(n).toLocaleString("en-US");
const num = n => Math.round(n).toLocaleString("en-US");
// "request_price": true shows Request price instead of a price (for example cars from China)
const onReq = c => !!(c && c.request_price);
const valid = c => c && c.year && c.make && c.model && (Number(c.price) > 0 || onReq(c)) && (c.photos || []).length;
const title = c => `${c.year} ${c.make} ${c.model}`;
const fullName = c => `${title(c)}${c.trim ? " " + c.trim : ""}`;
const sitePrice = c => Math.round((Number(c.price) || 0) * (1 + RATE));
// cars.com photos: the plain URL is the full-size image; /large/ is a lighter copy for thumbnails and previews
const large = src => (/platform\.cstatic-images\.com\/in\//.test(src) ? src.replace("/in/v2/", "/large/in/v2/") : src);
const abs = (src, origin) => (/^https?:\/\//.test(src) ? src : origin + "/" + String(src).replace(/^\/+/, ""));

export async function carPage(ref, request, env) {
  const url = new URL(request.url);
  const id = decodeURIComponent(ref).toUpperCase();
  let cars = [];
  try {
    const r = await env.ASSETS.fetch(new Request(new URL("/inventory.json", url)));
    if (r.ok) cars = await r.json();
  } catch (_) {}
  const car = (Array.isArray(cars) ? cars : []).find(c => String(c.id).toUpperCase() === id && valid(c));
  if (car && car.id !== ref) return Response.redirect(`${url.origin}/car/${encodeURIComponent(car.id)}`, 301);
  const html = car ? render(car, url.origin) : gone(id, url.origin);
  return new Response(request.method === "HEAD" ? null : html, {
    status: car ? 200 : 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}

function render(c, origin) {
  const page = `${origin}/car/${encodeURIComponent(c.id)}`;
  const price = sitePrice(c), req = onReq(c);
  const priceText = req ? "Request price" : usd(price);
  const from = c.origin || "the USA";
  const name = fullName(c);
  const photos = (c.photos || []).map(src => abs(src, origin));
  const st = ["available", "reserved", "sold"].includes(c.status) ? c.status : "available";
  const label = { available: "Available", reserved: "Reserved", sold: "Sold" }[st];
  const miles = Number(c.mileage) || 0;
  const milesText = miles ? `${num(miles)} mi` : "New";
  const specs = [
    ["Year", c.year], ["Make", c.make], ["Model", c.model], ["Trim", c.trim],
    ["Mileage", miles ? `${num(miles)} mi <span>${num(miles * 1.609344)} km</span>` : "New", true],
    ["Engine", c.engine], ["Drivetrain", c.drivetrain], ["Transmission", c.transmission], ["Fuel", c.fuel],
    ["Exterior", c.exterior], ["Interior", c.interior], ["Reference", c.id],
  ].filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v, raw]) => `<div><dt>${k}</dt><dd>${raw ? v : esc(v)}</dd></div>`).join("");
  const summary = [priceText, milesText, c.engine, c.exterior].filter(Boolean).join(" · ");
  const desc = `${summary}. From ${from} to your door in Nigeria with Meter Motors.`;
  const ask = req ? `Hello Meter Motors, please send me the price of the ${name} (ref ${c.id}). ${page}` : `Hello Meter Motors, I'm interested in the ${name} (ref ${c.id}) listed at ${usd(price)}. ${page}`;
  const shareText = `${name} · ${priceText}`;
  const ld = {
    "@context": "https://schema.org", "@type": "Car", name, brand: { "@type": "Brand", name: c.make }, model: c.model,
    vehicleModelDate: String(c.year), color: c.exterior || undefined, sku: c.id, image: photos.slice(0, 5), url: page,
    mileageFromOdometer: miles ? { "@type": "QuantitativeValue", value: miles, unitCode: "SMI" } : undefined,
    offers: { "@type": "Offer", ...(req ? {} : { price, priceCurrency: "USD" }), url: page, availability: st === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock", seller: { "@type": "Organization", name: "Meter Motors" } },
  };
  const gal = photos.map((src, k) => `<img src="${esc(k ? large(src) : src)}" data-full="${esc(src)}" alt="${esc(title(c))}, photo ${k + 1} of ${photos.length}"${k ? ' loading="lazy" hidden' : ' fetchpriority="high"'} decoding="async">`).join("");
  const thumbs = photos.length > 1 ? `<div class="thumbs" role="tablist" aria-label="Photos">${photos.map((src, k) => `<button type="button" role="tab" data-k="${k}" aria-label="Photo ${k + 1}"${k ? "" : ' aria-selected="true"'}><img src="${esc(large(src))}" alt="" loading="lazy" decoding="async"></button>`).join("")}</div>` : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} · ${esc(priceText)} · Meter Motors</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(page)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="Meter Motors">
<meta property="og:title" content="${esc(name)} · ${esc(priceText)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(page)}">
<meta property="og:image" content="${esc(large(photos[0]))}">
<meta property="og:image:alt" content="${esc(title(c))}">
${req ? "" : `<meta property="product:price:amount" content="${price}">
<meta property="product:price:currency" content="USD">`}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#182744">
${FAVICON}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,300..700&family=Outfit:wght@400&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>${CSS}</style>
</head>
<body>
${LOCKUP_DEFS}
<header><div class="bar">
 <a class="brand" href="/" aria-label="Meter Motors home"><svg class="lockup" viewBox="0 -8.30 1389.93 121.00" aria-hidden="true"><use href="#lockup"/></svg></a>
 <a class="back" href="/#inventory">All cars</a>
</div></header>
<main class="wrap">
 <section class="viewer" aria-label="Photos">
  <div class="stage">${gal}
   ${photos.length > 1 ? `<button type="button" class="nav prev" aria-label="Previous photo">‹</button><button type="button" class="nav next" aria-label="Next photo">›</button><span class="count"><b>1</b> / ${photos.length}</span>` : ""}
   <p class="gone" hidden>This listing may have ended. Message us and we will find you one like it.</p>
  </div>
  ${thumbs}
 </section>
 <section class="info">
  <span class="status ${st}"><i aria-hidden="true"></i>${label}</span>
  <h1>${esc(title(c))}</h1>
  ${c.trim ? `<p class="trim">${esc(c.trim)}</p>` : ""}
  <p class="quick">${[milesText, c.fuel, c.drivetrain, c.exterior].filter(Boolean).map(esc).join('<i aria-hidden="true">·</i>')}</p>
  <div class="price">
   ${req ? `<div class="main"><span>Price</span><b class="req">Request price</b></div>` : `<div class="main"><span>Price</span><b>${usd(price)}</b></div>
   <div class="row"><span>Estimated shipping to Nigeria</span><strong>${usd(shipOf(c))}</strong></div>
   <div class="row total"><span>Price with shipping</span><strong>${usd(price + shipOf(c))}</strong></div>`}
  </div>
  <div class="acts">
   ${st === "sold"
     ? `<a class="btn n" href="/?reserve=${encodeURIComponent(c.id)}&want=similar#inventory">Find me one like this</a>`
     : `<a class="btn n" href="/?reserve=${encodeURIComponent(c.id)}#inventory">${req ? "Request price" : "Reserve this car"}</a>`}
   <a class="btn wa" href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent(ask)}" target="_blank" rel="noopener">${WA_ICON}WhatsApp us</a>
  </div>
  <div class="share">
   <span>Share this car</span>
   <div>
    <a class="sbtn" href="https://wa.me/?text=${encodeURIComponent(shareText + "\n" + page)}" target="_blank" rel="noopener">${WA_ICON}WhatsApp</a>
    <button type="button" class="sbtn" id="copy">${LINK_ICON}<span>Copy link</span></button>
    <button type="button" class="sbtn" id="more" hidden>${SHARE_ICON}More</button>
   </div>
  </div>
 </section>
 <section class="details">
  <h2>Details</h2>
  <dl class="specs">${specs}</dl>
  <p class="note">Prices are in US dollars and include sourcing and purchase. Shipping to Nigeria is an estimate. Nigerian customs duty and clearing are not included and are confirmed with you before purchase. Cars can sell quickly, so we confirm availability, condition and history with you before anything is paid.</p>
 </section>
</main>
${FOOTER}
<div class="lb" id="lb" hidden><button type="button" class="x" aria-label="Close">×</button><img alt=""><button type="button" class="nav prev" aria-label="Previous photo">‹</button><button type="button" class="nav next" aria-label="Next photo">›</button></div>
<script>${JS.replace("__SHARE__", JSON.stringify({ title: shareText, text: `${name} · ${priceText} from Meter Motors`, url: page }).replace(/</g, "\\u003c"))}</script>
</body>
</html>`;
}

function gone(id, origin) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>This car is no longer listed · Meter Motors</title>
<meta name="robots" content="noindex">
<meta property="og:title" content="Meter Motors · Cars from the USA to your door in Nigeria">
<meta property="og:description" content="This car is no longer listed. See the cars we have now, or tell us the one you want.">
<meta property="og:url" content="${esc(origin)}/#inventory">
<meta name="theme-color" content="#182744">
${FAVICON}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,300..700&family=Outfit:wght@400&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
${LOCKUP_DEFS}
<header><div class="bar">
 <a class="brand" href="/" aria-label="Meter Motors home"><svg class="lockup" viewBox="0 -8.30 1389.93 121.00" aria-hidden="true"><use href="#lockup"/></svg></a>
 <a class="back" href="/#inventory">All cars</a>
</div></header>
<main class="wrap empty">
 <h1>This car is no longer listed</h1>
 <p>It may have been sold. See the cars we have now, or tell us the one you want and we will find it for you.</p>
 <div class="acts"><a class="btn n" href="/#inventory">See all cars</a><a class="btn o" href="/#get-started">Find me a car</a></div>
</main>
${FOOTER}
</body>
</html>`;
}

const WA_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3z"/></svg>`;
const LINK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>`;
const SHARE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`;
const FAVICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-12 -10 117 121'%3E%3Crect x='-12' y='-10' width='117' height='121' rx='22' fill='%23182744'/%3E%3Cg fill='%23ffc72c'%3E%3Crect x='0' y='0' width='10' height='34.4'/%3E%3Crect x='41.67' y='0' width='10' height='34.4'/%3E%3Crect x='83.33' y='0' width='10' height='34.4'/%3E%3Cpolygon points='59,45.6 69.2,45.6 43.2,100.9 33,100.9'/%3E%3C/g%3E%3C/svg%3E">`;
const FOOTER = `<footer><div class="wrap foot">
 <a class="brand" href="/" aria-label="Meter Motors home"><svg class="lockup" viewBox="0 -8.30 1389.93 121.00" aria-hidden="true"><use href="#lockup"/></svg></a>
 <p>Cars from the USA, delivered to your door in Nigeria.</p>
 <p class="c"><a href="https://wa.me/${WHATSAPP}" target="_blank" rel="noopener">WhatsApp ${WHATSAPP_LABEL}</a><a href="tel:${PHONE.replace(/\s/g, "")}">${PHONE}</a><a href="mailto:${EMAIL}">${EMAIL}</a></p>
</div></footer>`;

const CSS = `
:root{color-scheme:light dark;
 --bg:light-dark(#ffffff,#10151e);--soft:light-dark(#f4f5f8,#161c27);--card:light-dark(#ffffff,#1a212d);
 --ink:light-dark(#142036,#e9edf5);--mute:light-dark(#5a6478,#9aa6bd);--line:light-dark(#e3e6ec,#2a3242);
 --blue-ink:light-dark(#1f4283,#a3bbe6);--navy:#0b1e40;--deep:#182744;--yellow:#ffc72c}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font:400 16px/1.55 Inter,system-ui,sans-serif;font-optical-sizing:auto;-webkit-font-smoothing:antialiased}
h1,h2{font-weight:400;margin:0;text-wrap:balance}
a{color:inherit}
.wrap{max-width:1240px;margin:0 auto;padding:0 max(5vw,20px)}
header{background:var(--deep);color:#fff}
.bar{max-width:1240px;margin:0 auto;padding:0 max(5vw,20px);height:72px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.brand{display:flex;align-items:center;text-decoration:none;--lm:var(--yellow);--lt:#fff}
.brand svg.lockup{height:20px;width:230px;display:block;overflow:visible}
@media(max-width:520px){.brand svg.lockup{height:16px;width:184px}}
.back{display:inline-flex;align-items:center;gap:8px;font:600 12px Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;color:#fff;opacity:.9}
.back::before{content:"←";font-size:15px;letter-spacing:0}
.back:hover{opacity:1}
main.wrap{flex:1;width:100%;display:grid;grid-template-columns:minmax(0,1.45fr) minmax(320px,1fr);gap:28px 48px;padding-top:32px;padding-bottom:56px;align-items:start}
.viewer{grid-column:1;min-width:0}
.stage{position:relative;aspect-ratio:4/3;background:var(--soft);border-radius:6px;overflow:hidden}
.stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;cursor:zoom-in}
.stage img[hidden]{display:none}
.nav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:0;background:rgba(10,16,28,.55);color:#fff;font:300 30px/1 Inter,system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;padding:0 0 4px}
.nav:hover{background:rgba(10,16,28,.8)}
.stage .prev,.lb .prev{left:12px}.stage .next,.lb .next{right:12px}
.count{position:absolute;right:12px;bottom:12px;background:rgba(10,16,28,.6);color:#fff;font:500 13px Inter,system-ui,sans-serif;padding:5px 10px;border-radius:20px}
.count b{font-weight:600}
.gone{position:absolute;left:12px;right:12px;bottom:12px;margin:0;background:rgba(10,16,28,.8);color:#fff;padding:10px 14px;border-radius:4px;font-size:14px}
.thumbs{display:flex;gap:8px;margin-top:10px;overflow-x:auto;scrollbar-width:thin;padding-bottom:4px}
.thumbs button{flex:0 0 96px;aspect-ratio:4/3;padding:0;border:2px solid transparent;border-radius:4px;overflow:hidden;background:var(--soft);cursor:pointer;opacity:.7}
.thumbs button[aria-selected=true]{border-color:var(--yellow);opacity:1}
.thumbs img{width:100%;height:100%;object-fit:cover;display:block}
.info{grid-column:2;grid-row:1 / span 2;position:sticky;top:24px;display:flex;flex-direction:column;gap:14px}
.status{display:inline-flex;align-items:center;gap:9px;font:600 12px Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:light-dark(#15803d,#4ade80)}
.status i{width:10px;height:10px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18),0 0 10px 2px rgba(34,197,94,.7)}
.status.reserved{color:light-dark(#b45309,#fbbf24)}.status.reserved i{background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.18)}
.status.sold{color:var(--mute)}.status.sold i{background:#9aa3b2;box-shadow:none}
h1{font-size:clamp(30px,3.4vw,42px);line-height:1.1;letter-spacing:-.025em}
.trim{margin:-6px 0 0;color:var(--mute);font-size:18px}
.quick{margin:0;color:var(--mute);font-size:15px;display:flex;flex-wrap:wrap;gap:4px 10px}
.quick i{font-style:normal;opacity:.6}
.price{display:grid;gap:8px;padding:18px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-top:4px}
.price .main{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.price span{font-size:15px;color:var(--mute)}
.price .main span{font:600 11px Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.price .main b{font:500 38px/1 Inter,system-ui,sans-serif;letter-spacing:-.03em}
.price .main b.req{font-size:28px;letter-spacing:-.01em}
.price .row{display:flex;justify-content:space-between;gap:12px}
.price .row strong{font-weight:500}
.price .total{padding-top:8px;border-top:1px dashed var(--line)}
.price .total span{color:var(--ink)}
.acts{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 18px;border-radius:2px;border:1px solid transparent;font:600 13px/1 Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;cursor:pointer;white-space:nowrap}
.btn svg{width:18px;height:18px;fill:currentColor}
.btn.n{background:light-dark(#182744,#ffc72c);color:light-dark(#ffffff,#182744)}.btn.n:hover{background:light-dark(#22386a,#ffd457)}
.btn.o{border-color:currentColor;color:inherit}
.btn.wa{background:#25d366;color:#0b1e40}.btn.wa:hover{background:#3ee07a}
.share{display:flex;flex-direction:column;gap:10px;padding-top:6px}
.share>span{font:600 11px Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--mute)}
.share>div{display:flex;flex-wrap:wrap;gap:8px}
.sbtn{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border:1px solid var(--line);border-radius:20px;background:var(--card);color:var(--ink);font:500 14px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}
.sbtn:hover{border-color:var(--mute)}
.sbtn svg{width:17px;height:17px;fill:currentColor}
.sbtn svg[fill=none]{fill:none}
.sbtn.ok{border-color:#22c55e;color:light-dark(#15803d,#4ade80)}
.details{grid-column:1;min-width:0}
h2{font-size:24px;letter-spacing:-.018em;margin-bottom:6px}
.specs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px;margin:0}
.specs div{display:flex;justify-content:space-between;gap:16px;padding:13px 0;border-bottom:1px solid var(--line);min-width:0}
.specs dt{font-size:15px;color:var(--mute);flex:none}
.specs dd{margin:0;font-size:15px;font-weight:500;text-align:right;overflow-wrap:anywhere}
.specs dd span{display:block;font-weight:400;color:var(--mute);font-size:13px}
.note{margin:22px 0 0;font-size:13px;color:var(--mute);max-width:760px}
.btn:focus-visible,a:focus-visible,button:focus-visible{outline:2px solid var(--yellow);outline-offset:3px}
@media(max-width:900px){
 main.wrap{grid-template-columns:minmax(0,1fr);padding-top:0;gap:22px}
 .viewer{margin:0 calc(-1 * max(5vw,20px))}
 .stage{border-radius:0}
 .thumbs{padding:0 max(5vw,20px) 4px}
 .info{grid-column:1;grid-row:auto;position:static}
 .details{grid-column:1}
 .specs{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:400px){.acts{grid-template-columns:1fr}}
.lb{position:fixed;inset:0;z-index:50;background:rgba(6,10,18,.96);display:grid;place-items:center}
.lb[hidden]{display:none}
.lb img{max-width:100vw;max-height:100vh;object-fit:contain}
.lb .x{position:absolute;top:10px;right:14px;width:44px;height:44px;border:0;background:none;color:#fff;font:300 36px/1 Inter,system-ui,sans-serif;cursor:pointer}
main.empty{display:block;max-width:720px;padding-top:72px;padding-bottom:96px}
main.empty p{color:var(--mute);font-size:18px;margin:14px 0 28px}
main.empty .acts{grid-template-columns:auto auto;justify-content:start}
footer{background:var(--deep);color:rgba(255,255,255,.8)}
.foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px 28px;padding-top:32px;padding-bottom:32px;font-size:14px}
.foot p{margin:0}
.foot .c{display:flex;flex-wrap:wrap;gap:6px 20px}
.foot a:not(.brand){color:#fff;text-decoration:none}
.foot a:not(.brand):hover{text-decoration:underline}
`;

const JS = `
(() => {
  const S = __SHARE__;
  const stage = document.querySelector('.stage'); if (!stage) return;
  const imgs = [...stage.querySelectorAll('img')], tabs = [...document.querySelectorAll('.thumbs button')];
  const n = imgs.length, cnt = stage.querySelector('.count b');
  let k = 0;
  const go = i => {
    k = (i + n) % n;
    imgs.forEach((im, j) => { im.hidden = j !== k; if (j === k && im.loading === 'lazy') im.loading = 'eager'; });
    tabs.forEach((t, j) => t.setAttribute('aria-selected', j === k));
    if (cnt) cnt.textContent = k + 1;
    if (tabs[k]) tabs[k].scrollIntoView({block: 'nearest', inline: 'nearest'});
    if (!lb.hidden) lbImg.src = imgs[k].dataset.full;
  };
  const lb = document.getElementById('lb'), lbImg = lb.querySelector('img');
  stage.addEventListener('click', e => {
    if (e.target.closest('.prev')) return go(k - 1);
    if (e.target.closest('.next')) return go(k + 1);
    if (e.target.tagName === 'IMG') { lbImg.src = imgs[k].dataset.full; lbImg.alt = imgs[k].alt; lb.hidden = false; document.body.style.overflow = 'hidden'; }
  });
  tabs.forEach((t, j) => t.addEventListener('click', () => go(j)));
  const close = () => { lb.hidden = true; document.body.style.overflow = ''; };
  lb.addEventListener('click', e => {
    if (e.target.closest('.prev')) return go(k - 1);
    if (e.target.closest('.next')) return go(k + 1);
    if (e.target.closest('.x') || e.target === lb) close();
  });
  addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') go(k - 1); else if (e.key === 'ArrowRight') go(k + 1); else if (e.key === 'Escape' && !lb.hidden) close();
  });
  let x0 = null;
  [stage, lb].forEach(el => {
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, {passive: true});
    el.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(k + (dx < 0 ? 1 : -1)); }, {passive: true});
  });
  if (n < 2) { lb.querySelectorAll('.nav').forEach(b => b.hidden = true); }
  /* a cars.com listing that has ended returns a blank 310x207 image */
  const first = imgs[0];
  const check = () => { if (first.naturalWidth === 310 && first.naturalHeight === 207) stage.querySelector('.gone').hidden = false; };
  first.complete ? check() : first.addEventListener('load', check);
  const copy = document.getElementById('copy'), more = document.getElementById('more');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(S.url); }
    catch (_) { const t = document.createElement('textarea'); t.value = S.url; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    copy.classList.add('ok'); copy.querySelector('span').textContent = 'Link copied';
    setTimeout(() => { copy.classList.remove('ok'); copy.querySelector('span').textContent = 'Copy link'; }, 2200);
  });
  if (navigator.share) { more.hidden = false; more.addEventListener('click', () => navigator.share(S).catch(() => {})); }
})();
`;

const LOCKUP_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="lockup" viewBox="0.00 -8.30 1389.93 121.00"><g style="fill:var(--lm)"><rect x="0.00" y="-8.30" width="11.99" height="41.25"/><rect x="49.97" y="-8.30" width="11.99" height="41.25"/><rect x="99.93" y="-8.30" width="11.99" height="41.25"/><polygon points="70.75,46.38 82.98,46.38 51.80,112.70 39.57,112.70"/></g><g style="fill:var(--lt)"><path d="M191.92 100.0V0.0H200.69L243.36 70.09H237.34L280.00 0.0H288.78V100.0H276.29V21.82L279.15 22.58L244.73 79.09H235.96L201.54 22.58L204.40 21.82V100.0Z"/><path d="M324.36 100.0V0.0H336.85V100.0ZM332.74 100.0V88.61H390.66V100.0ZM332.74 54.32V43.36H385.94V54.32ZM332.74 11.38V0.0H389.89V11.38Z"/><path d="M443.90 100.0V2.84H456.39V100.0ZM409.49 11.38V0.0H490.79V11.38Z"/><path d="M519.00 100.0V0.0H531.48V100.0ZM527.38 100.0V88.61H585.29V100.0ZM527.38 54.32V43.36H580.58V54.32ZM527.38 11.38V0.0H584.52V11.38Z"/><path d="M623.73 56.01V45.57H651.56Q660.72 45.57 665.66 40.90Q670.59 36.22 670.59 28.24Q670.59 20.68 665.70 15.80Q660.81 10.91 651.66 10.91H623.73V0.0H651.88Q661.47 0.0 668.50 3.63Q675.53 7.26 679.33 13.59Q683.13 19.91 683.13 28.05Q683.13 36.47 679.33 42.75Q675.53 49.03 668.50 52.52Q661.47 56.01 651.88 56.01ZM615.45 100.0V0.0H627.93V100.0ZM674.15 100.0 637.44 54.65 649.32 50.66 690.03 100.0Z"/><path d="M759.63 100.0V0.0H768.40L811.07 70.09H805.05L847.72 0.0H856.49V100.0H844.00V21.82L846.86 22.58L812.45 79.09H803.67L769.25 22.58L772.12 21.82V100.0Z"/><path d="M937.48 101.44Q926.84 101.44 917.66 97.47Q908.49 93.49 901.61 86.41Q894.72 79.33 890.87 69.96Q887.02 60.59 887.02 49.85Q887.02 39.06 890.85 29.76Q894.67 20.46 901.51 13.43Q908.35 6.40 917.45 2.48Q926.55 -1.44 937.19 -1.44Q947.83 -1.44 956.96 2.48Q966.08 6.40 972.94 13.43Q979.80 20.46 983.65 29.83Q987.51 39.20 987.51 50.0Q987.51 60.74 983.68 70.11Q979.85 79.48 973.02 86.49Q966.18 93.49 957.10 97.47Q948.03 101.44 937.48 101.44ZM937.19 89.48Q948.15 89.48 956.56 84.35Q964.97 79.23 969.80 70.29Q974.64 61.35 974.64 49.85Q974.64 41.30 971.86 34.12Q969.08 26.95 964.05 21.63Q959.03 16.31 952.21 13.41Q945.40 10.51 937.19 10.51Q926.32 10.51 917.92 15.56Q909.51 20.62 904.70 29.49Q899.89 38.35 899.89 49.85Q899.89 58.40 902.67 65.70Q905.45 72.99 910.43 78.29Q915.41 83.58 922.27 86.53Q929.13 89.48 937.19 89.48Z"/><path d="M1037.64 100.0V2.84H1050.12V100.0ZM1003.23 11.38V0.0H1084.53V11.38Z"/><path d="M1150.62 101.44Q1139.98 101.44 1130.80 97.47Q1121.63 93.49 1114.75 86.41Q1107.86 79.33 1104.01 69.96Q1100.16 60.59 1100.16 49.85Q1100.16 39.06 1103.99 29.76Q1107.81 20.46 1114.65 13.43Q1121.49 6.40 1130.59 2.48Q1139.69 -1.44 1150.33 -1.44Q1160.97 -1.44 1170.10 2.48Q1179.22 6.40 1186.08 13.43Q1192.94 20.46 1196.79 29.83Q1200.64 39.20 1200.64 50.0Q1200.64 60.74 1196.82 70.11Q1192.99 79.48 1186.16 86.49Q1179.32 93.49 1170.24 97.47Q1161.17 101.44 1150.62 101.44ZM1150.33 89.48Q1161.29 89.48 1169.70 84.35Q1178.11 79.23 1182.94 70.29Q1187.77 61.35 1187.77 49.85Q1187.77 41.30 1185.00 34.12Q1182.22 26.95 1177.19 21.63Q1172.17 16.31 1165.35 13.41Q1158.54 10.51 1150.33 10.51Q1139.46 10.51 1131.06 15.56Q1122.65 20.62 1117.84 29.49Q1113.03 38.35 1113.03 49.85Q1113.03 58.40 1115.81 65.70Q1118.59 72.99 1123.57 78.29Q1128.55 83.58 1135.40 86.53Q1142.26 89.48 1150.33 89.48Z"/><path d="M1239.58 56.01V45.57H1267.41Q1276.57 45.57 1281.51 40.90Q1286.45 36.22 1286.45 28.24Q1286.45 20.68 1281.56 15.80Q1276.67 10.91 1267.51 10.91H1239.58V0.0H1267.73Q1277.32 0.0 1284.35 3.63Q1291.38 7.26 1295.18 13.59Q1298.98 19.91 1298.98 28.05Q1298.98 36.47 1295.18 42.75Q1291.38 49.03 1284.35 52.52Q1277.32 56.01 1267.73 56.01ZM1231.30 100.0V0.0H1243.79V100.0ZM1290.01 100.0 1253.29 54.65 1265.17 50.66 1305.88 100.0Z"/><path d="M1356.51 101.44Q1344.76 101.44 1336.37 97.08Q1327.99 92.72 1321.59 84.58L1330.12 76.10Q1334.96 82.92 1341.39 86.36Q1347.82 89.81 1356.98 89.81Q1366.17 89.81 1371.78 85.74Q1377.39 81.68 1377.39 74.51Q1377.39 68.80 1374.71 65.19Q1372.04 61.59 1367.65 59.27Q1363.26 56.95 1358.00 55.14Q1352.74 53.32 1347.49 51.23Q1342.23 49.13 1337.84 45.98Q1333.45 42.82 1330.77 37.84Q1328.10 32.85 1328.10 25.14Q1328.10 16.83 1332.16 10.89Q1336.22 4.95 1343.24 1.75Q1350.25 -1.44 1359.11 -1.44Q1368.88 -1.44 1376.59 2.35Q1384.29 6.16 1389.31 12.48L1380.77 20.96Q1376.24 15.60 1370.99 12.89Q1365.74 10.18 1358.82 10.18Q1350.51 10.18 1345.57 13.91Q1340.63 17.65 1340.63 24.34Q1340.63 29.61 1343.31 32.88Q1345.99 36.15 1350.38 38.35Q1354.77 40.55 1360.02 42.36Q1365.28 44.17 1370.54 46.34Q1375.79 48.51 1380.18 51.83Q1384.57 55.15 1387.25 60.37Q1389.93 65.60 1389.93 73.54Q1389.93 86.69 1380.91 94.06Q1371.89 101.44 1356.51 101.44Z"/></g></symbol></defs></svg>`;
