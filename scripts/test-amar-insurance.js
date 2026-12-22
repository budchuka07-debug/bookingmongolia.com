const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

const card = read("js/amar-insurance-notice.js");
[
  "Travel Protection",
  "Provider: Amar Insurance",
  "Learn about Travel Protection",
  "Аяллын хамгаалалт",
  "Даатгагч: Амар даатгал"
].forEach((text) => {
  assert.ok(card.includes(text), text);
});
assert.ok(!/included in Booking Mongolia's price/.test(card));
assert.ok(!/paid 50/.test(card));

const page = read("travel-insurance.html");
[
  "<title>Mongolia Travel Protection | Booking Mongolia</title>",
  "<h1 data-tp=\"title\">Booking Mongolia Travel Protection</h1>",
  "Travel with confidence. Explore Mongolia with protection.",
  "https://bookingmongolia.com/travel-insurance",
  "Amar Insurance is the insurance provider",
  "Package IV insurance valuation is 50,000,000 MNT ($14,300)",
  "They are not guaranteed payments to every traveler",
  "package IV",
  "БАГЦ VI",
  "Package V has an insurance valuation of 100,000,000 MNT ($28,600)",
  "Choosing package V is an extra payment",
  "does not list one fixed extra price",
  "Food poisoning, waterborne infectious disease, and respiratory infection.",
  "Optional additional cover",
  "bookingmongoliatour@gmail.com",
  "BreadcrumbList"
].forEach((text) => {
  assert.ok(page.includes(text), text);
});
assert.ok(!page.includes("InsuranceAgency"));
assert.ok(!page.includes("\"@type\":\"Product\""));
assert.ok(!page.includes("included in Booking Mongolia's price"));
assert.ok(!page.includes("hello@discovermongoliatours.com"));
assert.ok(!/noindex/i.test(page));

const bookingPages = [
  "booking.html",
  "tours-dates.html",
  "tours.html",
  "contact.html",
  "winter-tours/index.html",
  "winter-tours/khuvsgul-winter-adventure.html",
  "tours/gobi-desert-tour.html",
  "vip-helicopter-expedition.html"
];

bookingPages.forEach((file) => {
  const html = read(file);
  assert.ok(html.includes("data-travel-protection-card"), file + " card");
  assert.ok(html.includes("/js/amar-insurance-notice.js"), file + " script");
  assert.ok(html.includes("Provider: Amar Insurance"), file + " provider");
  assert.ok(html.includes("Learn about Travel Protection"), file + " link");
  assert.ok(!html.includes("Package IV insurance valuation is 50,000,000 MNT"), file + " long valuation copy");
  assert.ok(html.includes("Every traveler is arranged on package IV"), file + " package IV");
  assert.ok(html.includes("Package V is an extra payment"), file + " package line");
  assert.ok(!html.includes("package VI"), file + " package VI name");
  assert.ok(!html.includes("included in Booking Mongolia's price"), file + " price inclusion");
});

assert.ok(read("tours/horse-riding-tour.html").includes("<li>Travel insurance</li>"));
assert.ok(!read("tours/horse-riding-tour.html").includes("Amar Insurance package IV accident cover"));
assert.ok(read("vip-helicopter-expedition.html").includes("Travel insurance and personal medical coverage."));
assert.ok(!read("vip-helicopter-expedition.html").includes("Amar Insurance package IV accident cover"));
assert.ok(read("tours-dates.html").includes("'Travel insurance'"));
assert.ok(read("tours-dates.html").includes("'Insurance'"));
assert.ok(!read("tours-dates.html").includes("Amar Insurance package IV accident cover"));
assert.ok(read("travel-agreement.html").includes("Amar Insurance is the insurance provider"));
assert.ok(read("travel-agreement.html").includes("Package IV insurance valuation is 50,000,000 MNT"));
assert.ok(read("travel-agreement.html").includes("БАГЦ VI"));
assert.ok(read("travel-agreement.html").includes("Package V insurance valuation is 100,000,000 MNT"));
assert.ok(read("travel-insurance.html").includes("Package IV insurance valuation is 50,000,000 MNT"));
assert.ok(!read("travel-insurance.html").includes("Package VI"));
assert.ok(read("js/travel-protection-page.js").includes("package IV"));
assert.ok(read("js/travel-protection-page.js").includes("4-р багц"));
assert.ok(read("js/amar-insurance-notice.js").includes("Every traveler is arranged on package IV"));
assert.ok(read("js/amar-insurance-notice.js").includes("Package V is an extra payment"));
assert.ok(read("travel-agreement.html").includes("not a guaranteed payment"));
assert.ok(!read("travel-agreement.html").includes("included in Booking Mongolia's price"));
assert.ok(read("travel-agreement.html").includes("Email: bookingmongoliatour@gmail.com"));
assert.ok(!read("travel-agreement.html").includes("hello@discovermongoliatours.com"));
assert.ok(!read("booking.html").includes("hello@discovermongoliatours.com"));
assert.ok(read("index.html").includes('href="/travel-insurance"'));
assert.ok(read("js/site-i18n.js").includes("nav_travel_protection"));
assert.ok(fs.statSync(path.join(root, "documents/BookingMongolia-General-Travel-Agreement.pdf")).size > 100000);
assert.ok(fs.statSync(path.join(root, "public/documents/BookingMongolia-General-Travel-Agreement.pdf")).size > 100000);

console.log("amar insurance notice checks passed");
