# ProtoLab

Shop website for ProtoLab. Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser.

| To change | Edit |
|---|---|
| WhatsApp number, phone, address, hours | `SHOP` at the top of `js/data.js` |
| Products and prices | `PRODUCTS` in `js/data.js` |
| Project part lists | `PROJECTS` in `js/data.js` |
| A drawing to a real photo | put the file in `photos/` and add `photo:"photos/name.jpg"` to the product |

Prices use at most three leading digits (1,950 but not 1,955), because each price tag also shows the price as resistor colour bands.

The test site is served by GitHub Pages from the `gh-pages` branch. To update it: `git push origin develop develop:gh-pages`.

When the shop opens, set `preview: false` in `SHOP` and remove the `robots` line in `index.html`. With no WhatsApp number, checkout copies the order message instead of opening WhatsApp.
