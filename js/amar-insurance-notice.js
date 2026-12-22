(function (global) {
  var NOTICE = {
    en: {
      title: "Amar Insurance accident cover",
      lead: "Every traveler on a Booking Mongolia trip is insured equally on Amar Insurance domestic travel insurance package IV.",
      intro: "Amar Insurance states these package IV limits and cover:",
      items: [
        "Coverage limit: 50,000,000 MNT ($14,300).",
        "Medical treatment after injury from an insured risk: 45,000,000 MNT.",
        "Life insurance if the insured dies from an insured risk: 100% of the coverage limit after related costs are deducted. Cover also applies if the insured fully loses working capacity from an insured risk.",
        "Emergency care after injury from an insured risk: first examination and emergency medical service costs.",
        "Transport to a nearby hospital after injury or illness during the trip: up to 5,000,000 MNT.",
        "Covered risks: natural events; road-traffic accidents; livestock, pet, wild-animal, and insect impact; intentional or accidental acts or omissions of third parties; household-type accidents.",
        "Cover applies during the trip, in the territory of Mongolia, along the pre-notified route, 24 hours a day."
      ],
      promise: "When the trip is confirmed, Booking Mongolia issues an English insurance certificate before travelers arrive."
    },
    mn: {
      title: "Амар даатгалын ослын хамгаалалт",
      lead: "Booking Mongolia-ийн аяллын аялагч бүрийг Амар даатгалын дотоод аяллын даатгалын IV багцаар адилхан даатгана.",
      intro: "Амар даатгал IV багцын хязгаар болон хамгаалалтыг дараах байдлаар заасан:",
      items: [
        "Даатгалын үнэлгээ: 50,000,000 төгрөг ($14,300).",
        "Даатгалын эрсдэлийн улмаас гэмтэж бэртсэн үеийн эмчилгээний зардал: 45,000,000 төгрөг.",
        "Даатгалын эрсдэлийн улмаас амь насаа алдсан тохиолдолд холбогдох зардлыг хасаад даатгалын үнэлгээний 100 хувиар нөхөн төлнө. Даатгалын гэрээний эрсдэлийн улмаас хөдөлмөрийн чадвараа бүрэн алдсан тохиолдолд мөн хамаарна.",
        "Даатгалын эрсдэлийн улмаас бэртэж гэмтсэн үед анхан шатны үзлэг болон эмнэлгийн яаралтай тусламжийн үйлчилгээний зардал хамаарна.",
        "Аяллын үед бэртэж гэмтэх, өвдсөнөөс үүдэн ойр байрлах эмнэлэг рүү зөөн тээвэрлэх зардал: 5,000,000 төгрөг хүртэл.",
        "Хамрах эрсдэл: байгалийн нөлөөлөл; зам тээврийн осол; мал, амьтны нөлөөлөл; гуравдагч этгээдийн санаатай болон санамсаргүй үйлдэл, эс үйлдэхүй; ахуйн хүрээний осол.",
        "Хамгаалалт аяллын хугацаанд, Монгол Улсын нутаг дэвсгэрт, урьдчилан мэдэгдсэн аяллын маршрутын дагуу 24 цагийн турш үйлчилнэ."
      ],
      promise: "Аялал баталгаажмагц, аялагчид ирэхээс өмнө Booking Mongolia англи хэл дээрх даатгалын гэрчилгээ олгоно."
    }
  };

  function currentLang() {
    if (global.BM_I18N && typeof global.BM_I18N.getLang === "function") {
      var lang = global.BM_I18N.getLang();
      if (lang === "mn") return "mn";
    }
    var htmlLang = (document.documentElement && document.documentElement.lang) || "en";
    return htmlLang === "mn" ? "mn" : "en";
  }

  function render(el, lang) {
    var copy = NOTICE[lang] || NOTICE.en;
    el.setAttribute("lang", lang);
    el.innerHTML =
      "<h2>" + copy.title + "</h2>" +
      "<p>" + copy.lead + "</p>" +
      "<p>" + copy.intro + "</p>" +
      "<ul>" + copy.items.map(function (item) { return "<li>" + item + "</li>"; }).join("") + "</ul>" +
      "<p>" + copy.promise + "</p>";
  }

  function ensureStyle() {
    if (document.getElementById("amar-insurance-notice-style")) return;
    var style = document.createElement("style");
    style.id = "amar-insurance-notice-style";
    style.textContent =
      ".amar-insurance-notice{max-width:1100px;margin:20px auto;padding:18px 20px;border:1px solid #d7e3ef;border-radius:16px;background:#f8fbff;color:#1f2937;line-height:1.6}" +
      ".amar-insurance-notice h2{margin:0 0 10px;font-size:20px;color:#0d3b66}" +
      ".amar-insurance-notice p{margin:0 0 10px}" +
      ".amar-insurance-notice ul{margin:0 0 10px;padding-left:18px}" +
      ".amar-insurance-notice li{margin:4px 0}" +
      "@media (max-width:720px){.amar-insurance-notice{margin-left:18px;margin-right:18px}}";
    document.head.appendChild(style);
  }

  function mount() {
    ensureStyle();
    var nodes = document.querySelectorAll("[data-amar-insurance-notice]");
    var lang = currentLang();
    nodes.forEach(function (el) {
      render(el, lang);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  if (global.BM_I18N) {
    global.BM_I18N.onChange = global.BM_I18N.onChange || [];
    global.BM_I18N.onChange.push(function () {
      mount();
    });
  } else {
    document.addEventListener("DOMContentLoaded", function () {
      if (!global.BM_I18N) return;
      global.BM_I18N.onChange = global.BM_I18N.onChange || [];
      global.BM_I18N.onChange.push(function () {
        mount();
      });
      mount();
    });
  }

  global.BM_AMAR_INSURANCE_NOTICE = NOTICE;
})(typeof window !== "undefined" ? window : globalThis);
