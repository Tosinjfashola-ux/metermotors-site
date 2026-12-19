# Meter Motors website

The live site for metermotors.com, served by the Cloudflare Worker `metermotors-site` (build command `npx wrangler deploy`, production branch `main`). Everything the site shows is in the `public` folder; the request and call forms are handled by `src/index.js`.

## Inventory

The Inventory page (metermotors.com/#inventory) reads `public/inventory.json`. While the list is empty the page shows a "New arrivals are on the way" message and the Inventory links stay hidden in the header and footer. They appear on their own once at least one car is listed.

Each car is one entry:

```json
{
  "id": "MM-1001",
  "year": 2023,
  "make": "Mercedes-Benz",
  "model": "GLE",
  "trim": "450 4MATIC",
  "price": 62000,
  "mileage": 18500,
  "engine": "3.0L inline-6 mild hybrid",
  "drivetrain": "AWD",
  "transmission": "9-speed automatic",
  "fuel": "Petrol",
  "exterior": "Polar White",
  "interior": "Black leather",
  "vin": "",
    "status": "available",
  "photos": [
    "media/inventory/mm-1001/front.jpg",
    "media/inventory/mm-1001/rear.jpg",
    "media/inventory/mm-1001/side.jpg",
    "media/inventory/mm-1001/interior.jpg",
    "media/inventory/mm-1001/detail.jpg"
  ]
}
```

- `price` is the seller's listed price in US dollars. The site shows the listed price plus 6% (rounded to the dollar) and an estimated cost of shipping to Nigeria: $1,700 for most cars and $3,000 for Lamborghini, Ferrari, McLaren and Rolls-Royce (set in `INV` in `index.html`, and in `src/car.js` for the car pages).
- `status` is `available`, `reserved` or `sold`. Sold cars show "Find me one like this" instead of "Reserve this car".
- The order of the list is the "Most relevant" order on the page (the default), so put the cars you most want people to see first.
- "Reserve this car" opens a short panel with the car already filled in; the customer adds their name and number and the request is emailed as "Reservation MR-… from …".
- Put photos in the order front, rear, side, interior, then any extras. The card shows five; the rest open in the photo viewer.
- Photos can be cars.com image URLs or files in `public/media/cars/<ref>/` (used for cars Tosin sends from other sites, with dealer details already removed).
- `vin` and `trim` are optional. A car without a year, make, model, price or photo is not shown.
- `"request_price": true` (with no `price`) shows "Request price" instead of a price and estimated shipping, on the card, the car page and in the chat; the main button becomes "Request price" and the request arrives as a reservation email asking for the price. Add `"origin": "China"` for cars that are not in the USA (the car page's link preview then says "From China to your door in Nigeria"). Used for the two Jetour T2s (MM-T2SDWG and MM-T2CPRO), whose photos are files in `public/media/cars/`.

## Car pages

Every car on the Inventory page has its own page at `metermotors.com/car/<ref>` (for example `/car/MM-395FFE`). Clicking the car's name on its card opens the page in a new tab.

- The page is built by the Worker (`src/car.js`) from the car's entry in `inventory.json`, so it always shows the same photos, details and price as the card: listed price plus 6%, estimated shipping and the two added together.
- It has Reserve, WhatsApp and share buttons (WhatsApp, Copy link, and the phone's own share sheet). Reserve goes back to the site with the reservation panel open for that car.
- Links shared on WhatsApp, iMessage or social media show the car's name, price and first photo.
- When a car is removed from `inventory.json`, its link shows "This car is no longer listed" with links to the cars we have now.

The showroom tile on the home page shows three cars in stock (picked at random, different makes) linking to their pages, and a quick "Find my car" box that fills in the make and model on the request form.

## Chat assistant

A small "Chat with us" button sits in the bottom-right corner of every page. The panel opens only when a visitor clicks it, and the arrow button (or Esc) minimises it again; on phones it opens as a sheet from the bottom and the button shrinks to an icon.

- The suggested questions (SUVs, budget, our process, costs, timing, talk to a person) are answered instantly on the page from `inventory.json` and the FAQ.
- Typed questions go to `POST /api/chat`, which asks Workers AI (`ai` binding in `wrangler.jsonc`, model in `src/index.js`) using the site's facts and the current car list. If the AI is unavailable, the page falls back to its own answers.
- Cars the assistant mentions appear as small cards with Photos and Reserve buttons.
- "Talk to a person" offers WhatsApp and a short name-and-number form; it is emailed to the inbox as a "Chat enquiry" with the conversation attached.
