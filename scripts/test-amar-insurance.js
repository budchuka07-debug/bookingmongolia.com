const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

const notice = read("js/amar-insurance-notice.js");
[
  "package IV",
  "Package IV insurance valuation is 50,000,000 MNT ($14,300)",
  "Compensation is paid under the compensation conditions below",
  "45,000,000 MNT",
  "up to 5,000,000 MNT",
  "English insurance certificate before travelers arrive",
  "IV багцын даатгалын үнэлгээ 50,000,000 төгрөг",
  "англи хэл дээрх даатгалын гэрчилгээ"
].forEach((text) => {
  assert.ok(notice.includes(text), text);
});
assert.ok(!notice.includes("Coverage limit: 50,000,000 MNT"));
assert.ok(!/paid 50/.test(notice));

const bookingPages = [
  "booking.html",
  "tours-dates.html",
  "tours.html",
  "contact.html",
  "winter-tours/index.html",
  "winter-tours/khuvsgul-winter-adventure.html",
  "winter-tours/khentii-chinggis-khan.html",
  "winter-tours/central-mongolia-winter.html",
  "winter-tours/terelj-winter.html",
  "tours/gobi-desert-tour.html",
  "vip-helicopter-expedition.html"
];

bookingPages.forEach((page) => {
  const html = read(page);
  assert.ok(html.includes("data-amar-insurance-notice"), page + " notice");
  assert.ok(html.includes("/js/amar-insurance-notice.js"), page + " script");
  assert.ok(html.includes("package IV"), page + " package IV");
  assert.ok(html.includes("insurance valuation is 50,000,000 MNT"), page + " valuation");
  assert.ok(html.includes("English insurance certificate"), page + " certificate");
  assert.ok(!html.includes("Coverage limit: 50,000,000 MNT"), page + " old coverage-limit line");
});

const winter = [
  "winter-tours/khuvsgul-winter-adventure.html",
  "winter-tours/khentii-chinggis-khan.html",
  "winter-tours/central-mongolia-winter.html",
  "winter-tours/terelj-winter.html",
  "js/winter-tours-i18n.js"
].map(read).join("\n");

assert.ok(!/Travelers should arrange their own travel insurance/.test(winter));
assert.ok(!/Аялагч өөрөө аяллын даатгал/.test(winter));
assert.ok(!winter.includes('data-i18n="wt_ex_2">Travel insurance'));
assert.ok(read("tours/horse-riding-tour.html").includes("Amar Insurance package IV"));
assert.ok(!read("tours/horse-riding-tour.html").includes("<li>Travel insurance</li>"));
assert.ok(!read("vip-helicopter-expedition.html").includes("Travel insurance and personal medical coverage."));
assert.ok(!read("tours-dates.html").includes("'Travel insurance'"));
assert.ok(!read("tours-dates.html").includes("'Insurance'"));
assert.ok(read("travel-agreement.html").includes("package IV"));
assert.ok(read("travel-agreement.html").includes("insurance valuation is 50,000,000 MNT"));
assert.ok(read("scripts/generate-agreement-pdf.js").includes("insurance valuation: 50,000,000 MNT"));
assert.ok(!read("travel-agreement.html").includes("Guest is responsible for valid passport/visa and travel insurance."));
assert.ok(read("scripts/generate-agreement-pdf.js").includes("package IV"));

console.log("amar insurance notice checks passed");
