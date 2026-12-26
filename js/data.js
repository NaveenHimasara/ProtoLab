/* ProtoLab shop settings. Phone, email, bank details, courier charge and free delivery are only the start values:
   change them in the staff office, Web settings. Items, prices, stock and categories are not here: they come from the ERP (staff office). */

const SHOP = {
  phone: "(+94) 71 361 0291",
  email: "sample@gmail.com",
  address: "",    // shown in the footer
  map: "",        // Google Maps link for "Store Location"
  hours: "Weekdays 9:30 AM to 6:30 PM | Saturday 10:00 AM to 5:00 PM",
  days: [["Monday to Friday", "9:30 AM to 6:30 PM"], ["Saturday", "10:00 AM to 5:00 PM"]],  // shown in the footer
  // Full page links. An empty one shows its icon without a link during the test stage and is hidden after it.
  social: {facebook: "", instagram: "", youtube: "", x: ""},
  cards: true,    // Visa and Mastercard logos in the footer. Set false if you do not take cards.
  freeDelivery: 25000,  // rupees
  courier: 450,   // courier fee in rupees, for orders under freeDelivery
  bank: {bank: "", branch: "", name: "", number: ""},  // shown at checkout for bank transfers. Empty lines say "Will be added soon".
  accounts: "https://hgnhimasara.tail9f2b5a.ts.net:10000/protolab",   // address of the account server (server/accounts.py). The live products come from here too. Empty: accounts are closed.
  preview: true   // true shows the "sample prices" notice. Set false when prices are real.
};

/* What the front page shows, by product id. Items added to the ERP later come first in New Arrivals by themselves.
   Restock is made from the ERP: items that were out of stock and have stock again. */
const POPULAR = ["esp32s3", "uno", "hcsr04", "sg90", "oled", "relay", "l298n", "dht22", "nema17"];
const NEW_ARRIVALS = ["esp32s3", "oled", "a4988", "mg996r", "dht22", "led", "l298n", "mpu6050", "pico", "to220", "leadscrew", "relay", "batt9v", "lcd", "coupler", "dip28", "sg90", "terminal", "seg7", "meter", "to92"];

/* Texts behind the footer links. DRAFTS: read them and change them to your real rules before the shop opens. */
const POLICIES = {
  privacy: ["Privacy Policy", ["Without an account, your cart and favourites are saved only in your own browser.", "With an account, we keep your name, email, phone, addresses, cart, favourites and order history on our own server. Your password is stored only in a scrambled form that we cannot read.", "You can delete your account at any time on the My Account page. Safety copies are removed after 14 days.", "An item list or Excel sheet that you add is read on your device. The file is not uploaded.", "We count which products are opened, and which words are searched or written in an item list, so we know what to bring to the shop. These counts are kept without your name or account.", "When you order without an account, we keep the name, phone number and address of that order.", "We use your order only to prepare and deliver it."]],
  returns: ["Return Policy", ["You can return a product within 5 days.", "You get your money back or a replacement.", "Contact us before you send a product back."]],
  terms: ["Terms and Conditions", ["Prices are in Sri Lankan rupees.", "We confirm the stock, the total and the delivery cost before you pay.", "Items marked as a request are not part of the order until we confirm the price."]]
};
