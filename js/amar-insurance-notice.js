(function (global) {
  var CARD = {
    en: {
      kicker: "Travel Protection",
      title: "Travel Protection",
      provider: "Provider: Amar Insurance",
      benefit: "If an unexpected accident happens, the traveler has insurance arranged through Amar Insurance.",
      packageLine: "Every traveler is arranged on the 50,000,000 MNT package. Package V is an extra payment.",
      link: "Learn about Travel Protection"
    },
    mn: {
      kicker: "Аяллын хамгаалалт",
      title: "Аяллын хамгаалалт",
      provider: "Даатгагч: Амар даатгал",
      benefit: "Гэнэтийн осол гарвал аялагч Амар даатгалаар дамжуулан даатгалтай байна.",
      packageLine: "Аялагч бүрийг 50,000,000 төгрөгийн багцаар зохион байгуулна. V багц нэмэлт төлбөртэй.",
      link: "Аяллын хамгаалалтын тухай"
    },
    ja: {
      kicker: "Travel Protection",
      title: "Travel Protection",
      provider: "Provider: Amar Insurance",
      benefit: "If an unexpected accident happens, the traveler has insurance arranged through Amar Insurance.",
      packageLine: "Every traveler is arranged on the 50,000,000 MNT package. Package V is an extra payment.",
      link: "Learn about Travel Protection"
    },
    ko: {
      kicker: "Travel Protection",
      title: "Travel Protection",
      provider: "Provider: Amar Insurance",
      benefit: "If an unexpected accident happens, the traveler has insurance arranged through Amar Insurance.",
      packageLine: "Every traveler is arranged on the 50,000,000 MNT package. Package V is an extra payment.",
      link: "Learn about Travel Protection"
    }
  };

  function currentLang() {
    if (global.BM_I18N && typeof global.BM_I18N.getLang === "function") {
      var lang = global.BM_I18N.getLang();
      if (CARD[lang]) return lang;
    }
    var htmlLang = (document.documentElement && document.documentElement.lang) || "en";
    return CARD[htmlLang] ? htmlLang : "en";
  }

  function render(el, lang) {
    var copy = CARD[lang] || CARD.en;
    el.setAttribute("lang", lang === "mn" ? "mn" : "en");
    el.innerHTML =
      "<h2>" + copy.title + "</h2>" +
      "<p>" + copy.provider + "</p>" +
      "<p>" + copy.benefit + "</p>" +
      "<p>" + copy.packageLine + "</p>" +
      '<p><a href="/travel-insurance">' + copy.link + "</a></p>";
  }

  function ensureStyle() {
    if (document.getElementById("travel-protection-style")) return;
    var link = document.createElement("link");
    link.id = "travel-protection-style";
    link.rel = "stylesheet";
    link.href = "/css/travel-protection.css";
    document.head.appendChild(link);
  }

  function addNavLink() {
    var navs = document.querySelectorAll("#siteNav, nav.nav-links, .tp-nav");
    navs.forEach(function (nav) {
      if (nav.querySelector('a[href="/travel-insurance"]')) return;
      var link = document.createElement("a");
      link.href = "/travel-insurance";
      link.setAttribute("data-i18n", "nav_travel_protection");
      var lang = currentLang();
      link.textContent = lang === "mn" ? "Аяллын хамгаалалт" : "Travel Protection";
      nav.appendChild(link);
    });
  }

  function addFooterLink() {
    document.querySelectorAll(".footer-links, .tp-footer .tp-wrap").forEach(function (footer) {
      if (footer.querySelector('a[href="/travel-insurance"]')) return;
      var link = document.createElement("a");
      link.href = "/travel-insurance";
      link.textContent = currentLang() === "mn" ? "Аяллын хамгаалалт" : "Travel Protection";
      footer.appendChild(link);
    });
  }

  function mount() {
    ensureStyle();
    var lang = currentLang();
    document.querySelectorAll("[data-travel-protection-card], [data-amar-insurance-notice]").forEach(function (el) {
      el.classList.add("tp-card");
      render(el, lang);
    });
    addNavLink();
    addFooterLink();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  if (global.BM_I18N) {
    global.BM_I18N.onChange = global.BM_I18N.onChange || [];
    global.BM_I18N.onChange.push(function () { mount(); });
  } else {
    document.addEventListener("DOMContentLoaded", function () {
      if (!global.BM_I18N) return;
      global.BM_I18N.onChange = global.BM_I18N.onChange || [];
      global.BM_I18N.onChange.push(function () { mount(); });
      mount();
    });
  }

  global.BM_TRAVEL_PROTECTION_CARD = CARD;
})(typeof window !== "undefined" ? window : globalThis);
