(() => {
  const brandList = document.getElementById("brand-list");
  const brandFilter = document.getElementById("brand-filter");
  if (!brandList || !brandFilter || !window.supabase || !window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return;

  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  const bucket = db.storage.from("product-images");

  function companyNameFromFilename(filename) {
    let name = String(filename || "").replace(/\.pdf$/i, "").replace(/^\d+-/, "");
    name = name.replace(/^[a-f0-9]{8,16}-/i, "").replace(/[-_]+/g, " ").trim();
    const known = ["FABER","FRANKE","HAFELE","OZONE","DORMA","EBCO","GODREJ","HETTICH","BLUM","YALE","EUROPA","KICH"];
    const match = known.find(brand => new RegExp("\\b" + brand + "\\b", "i").test(name));
    if (match) return match;
    return name.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 100);
  }

  async function addCompanyCatalogueBrands() {
    try {
      const { data, error } = await bucket.list("catalogues/parties", {
        limit: 100,
        sortBy: { column: "created_at", order: "desc" }
      });
      if (error) throw error;

      const pdfs = (data || []).filter(file => file.name && file.name.toLowerCase().endsWith(".pdf"));
      for (const file of pdfs) {
        const path = "catalogues/parties/" + file.name;
        const metaPath = path.replace(/\.pdf$/i, ".json");
        let meta = {};
        try {
          const metaUrl = bucket.getPublicUrl(metaPath).data.publicUrl;
          const response = await fetch(metaUrl, { cache: "no-store" });
          if (response.ok) meta = await response.json();
        } catch (_) {}

        const companyName = String(meta.companyName || companyNameFromFilename(file.name)).trim();
        if (!companyName) continue;
        const pdfUrl = bucket.getPublicUrl(path).data.publicUrl;
        const normalized = companyName.toLowerCase();

        // Keep the existing product brand chips and dropdown entries unchanged.
        const existingChip = [...brandList.querySelectorAll("[data-brand]")]
          .find(el => String(el.dataset.brand || "").trim().toLowerCase() === normalized);

        let chip = existingChip;
        if (!chip) {
          chip = document.createElement("button");
          chip.type = "button";
          chip.className = "brand-chip company-catalogue-brand";
          chip.textContent = companyName;
          brandList.append(chip);
        }
        if (!chip.dataset.companyCatalogueBound) {
          chip.dataset.companyCatalogueBound = "true";
          chip.dataset.companyCatalogueUrl = pdfUrl;
          chip.setAttribute("aria-label", "Open " + companyName + " company catalogue PDF");
          chip.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            window.open(pdfUrl, "_blank", "noopener");
          });
        }

        const catalogueOption = [...brandFilter.options]
          .find(option => option.value === "catalogue:" + pdfUrl);
        if (!catalogueOption) {
          brandFilter.add(new Option(companyName + " (PDF Catalogue)", "catalogue:" + pdfUrl));
        }
      }

      // Selecting a catalogue-only brand opens its PDF instead of filtering products.
      brandFilter.addEventListener("change", () => {
        const value = brandFilter.value;
        if (value.startsWith("catalogue:")) {
          const url = value.slice("catalogue:".length);
          brandFilter.value = "";
          window.open(url, "_blank", "noopener");
        }
      });
    } catch (error) {
      console.error("Homepage company brand catalogue loading failed:", error);
    }
  }

  addCompanyCatalogueBrands();
})();