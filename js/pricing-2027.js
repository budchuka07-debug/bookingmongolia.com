/**
 * 2027 public tour rates. USD per person per day.
 * One tier only. The Gobi, Tsaatan and Altai tables already include
 * their higher daily rate, so nothing adds another $30 on top.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.BMPricing = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  var RATES = {
    standard: { 2: 260, 3: 220, 4: 190 },
    gobi: { 2: 290, 3: 250, 4: 220 },
    tsaatan: { 2: 290, 3: 250, 4: 220 },
    altai: { 2: 290, 3: 250, 4: 220 }
  };

  function tierFor(tour) {
    if (!tour || tour.priceMode === "ask") return null;
    var blob = String((tour.id || "") + " " + (tour.name || "")).toLowerCase();
    if (/altai[- ]tavan[- ]bogd|tavan bogd/.test(blob)) return "altai";
    if (/tsaatan|reindeer|taiga/.test(blob)) return "tsaatan";
    if (tour.region === "gobi" || /\bgobi\b/.test(blob)) return "gobi";
    return "standard";
  }

  function partySize(travelers) {
    var n = parseInt(String(travelers == null ? "" : travelers).replace(/[^\d]/g, ""), 10);
    if (!n || n < 1) return 0;
    if (n >= 4) return 4;
    return n;
  }

  function travelerCount(travelers, size) {
    var n = parseInt(String(travelers == null ? "" : travelers).replace(/[^\d]/g, ""), 10);
    if (size === 4) return Math.max(4, n || 4);
    return size;
  }

  function dayCount(tour) {
    var days = Number(tour && tour.days) || 0;
    var daysMax = Number(tour && tour.daysMax) || days;
    if (daysMax < days) daysMax = days;
    return { days: days, daysMax: daysMax };
  }

  function quote(tour, travelers) {
    var span = dayCount(tour);
    var days = span.days;
    var daysMax = span.daysMax;
    if (!tour || tour.priceMode === "ask" || days < 1) {
      return { quote: true, reason: "ask", days: days, daysMax: daysMax, tier: null };
    }
    var tier = tierFor(tour);
    var size = partySize(travelers);
    if (size === 1) {
      return { quote: true, reason: "solo", tier: tier, days: days, daysMax: daysMax, travelers: 1, daily: null };
    }
    var daily = RATES[tier][size];
    var count = travelerCount(travelers, size);
    var perPerson = daily * days;
    var perPersonMax = daily * daysMax;
    return {
      quote: false,
      reason: null,
      tier: tier,
      daily: daily,
      days: days,
      daysMax: daysMax,
      travelers: count,
      perPerson: perPerson,
      perPersonMax: perPersonMax,
      total: perPerson * count,
      totalMax: perPersonMax * count
    };
  }

  var PACKAGES = {
    budget: { id: "budget", name: "Budget" },
    standard: { id: "standard", name: "Standard" },
    premium: { id: "premium", name: "Premium" }
  };

  function packageKey(packageId) {
    var key = String(packageId || "standard").toLowerCase();
    return PACKAGES[key] ? key : "standard";
  }

  function adjustedDaily(baseDaily, packageId) {
    var key = packageKey(packageId);
    if (key === "budget") return Math.round(baseDaily * 0.9);
    if (key === "premium") return baseDaily + 50;
    return baseDaily;
  }

  function packageQuote(tour, travelers, packageId) {
    var base = quote(tour, travelers);
    var key = packageKey(packageId);
    var pack = PACKAGES[key];
    if (base.quote) {
      return {
        quote: true,
        reason: base.reason,
        tier: base.tier,
        days: base.days,
        travelers: base.travelers,
        daily: null,
        packageId: key,
        packageName: pack.name,
        baseDaily: null
      };
    }
    var daily = adjustedDaily(base.daily, key);
    var daysMax = base.daysMax && base.daysMax > base.days ? base.daysMax : base.days;
    var perPerson = daily * base.days;
    var perPersonMax = daily * daysMax;
    return {
      quote: false,
      reason: null,
      tier: base.tier,
      packageId: key,
      packageName: pack.name,
      baseDaily: base.daily,
      daily: daily,
      days: base.days,
      daysMax: daysMax,
      travelers: base.travelers,
      perPerson: perPerson,
      perPersonMax: perPersonMax,
      total: perPerson * base.travelers,
      totalMax: perPersonMax * base.travelers
    };
  }

  function dayPhrase(days, daysMax) {
    if (daysMax > days) return days + "–" + daysMax + " days";
    return days + (days === 1 ? " day" : " days");
  }

  function publicLine(tour) {
    var priced = quote(tour, 4);
    if (priced.quote) return "2027 price: Request a Quote.";
    var amount = priced.daysMax > priced.days
      ? money(priced.perPerson) + "–" + money(priced.perPersonMax) + " per person for " + dayPhrase(priced.days, priced.daysMax)
      : money(priced.perPerson) + " per person for " + dayPhrase(priced.days, priced.daysMax);
    return "2027 standard rate for 4 or more travelers: " + amount + " (" + money(priced.daily) + " per person per day, group of 4 or more). One traveler is a quote.";
  }

  function publicCard(tour) {
    var priced = quote(tour, 4);
    if (priced.quote) return "Request a Quote";
    if (priced.daysMax > priced.days) {
      return "From " + money(priced.perPerson) + "–" + money(priced.perPersonMax) + " / person for " + priced.days + "–" + priced.daysMax + " days";
    }
    return "From " + money(priced.perPerson) + " / person for " + dayPhrase(priced.days, priced.daysMax);
  }

  function money(value) {
    return "$" + Number(value).toLocaleString("en-US");
  }

  function fromLabel(tour) {
    var priced = quote(tour, 4);
    if (priced.quote) return "Request a Quote";
    return "From " + money(priced.daily) + " / person / day";
  }

  return {
    RATES: RATES,
    tierFor: tierFor,
    quote: quote,
    packageQuote: packageQuote,
    money: money,
    fromLabel: fromLabel,
    publicLine: publicLine,
    publicCard: publicCard
  };
});
