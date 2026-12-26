# ProtoLab

Shop website for ProtoLab. Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser.

| To change | Edit |
|---|---|
| Phone, address, hours | `SHOP` at the top of `js/data.js` |
| Items, prices, stock, SKU, texts, categories | the ERP (staff office). They reach the page by themselves |
| Stock numbers | `stock` on the product, or the sample `stock` in `SHOP` |
| Copy of the products for when the server is away | `node tools/copy.js`, before each update of the site |
| Most popular, New Arrivals, Restock | `POPULAR`, `NEW_ARRIVALS`, `RESTOCK` in `js/data.js` |
| Free delivery limit, map link, footer hours, social links, card logos | `freeDelivery`, `map`, `days`, `social`, `cards` in `SHOP` |
| Privacy, return and terms texts | `POLICIES` in `js/data.js` |
| Excel template customers download | `protolab-item-list.xlsx` |
| A 3D picture to a real photo | put the file in `photos/` and add `photo:"photos/name.jpg"` to the product |

## Customer accounts

`server/` holds the account server (Python standard library, one SQLite file). It runs on the shop's Raspberry Pi: copy the folder there and run `sudo bash install.sh`. Settings are in `/etc/protolab.env`, accounts in `/var/lib/protolab` with a daily backup. `accounts` in `SHOP` is its public address. When it is empty or not reachable, the shop still works without sign-in.

All product pictures come from the 3D models in `js/models.js`. `js/models.js` is only used to draw them, not by the shop page. After changing a model, run `node tools/render.js` to redraw the pictures in `img/`.

The test site is served by GitHub Pages from the `gh-pages` branch. To update it: `git push origin develop develop:gh-pages`.

When the shop opens, set `preview: false` in `SHOP` and remove the `robots` line in `index.html`. Fill in `bank` (shown at checkout) and set the real `courier` fee. Place order does not send the order to the shop yet.
