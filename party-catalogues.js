(() => {
  const status = document.getElementById("party-catalogue-status");
  const list = document.getElementById("party-catalogue-list");
  if (!status || !list || !window.supabase || !window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return;
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  const bucket = db.storage.from("product-images");
  const safeName = filename => {
    let name = String(filename || "").replace(/\.pdf$/i, "").replace(/^\d+-/, "");
    name = name.replace(/^[a-f0-9]{8,16}-/i, "").replace(/[-_]+/g, " ").trim();
    const known = ["FABER","FRANKE","HAFELE","OZONE","DORMA","EBCO","GODREJ","HETTICH","BLUM","YALE","EUROPA","KICH"];
    const match = known.find(brand => new RegExp("\\b" + brand + "\\b", "i").test(name));
    return match || name.replace(/\b\w/g, c => c.toUpperCase());
  };
  async function load() {
    try {
      const { data, error } = await bucket.list("catalogues/parties", {
        limit: 100, sortBy: { column: "created_at", order: "desc" }
      });
      if (error) throw error;
      const files = (data || []).filter(file => file.name && file.name.toLowerCase().endsWith(".pdf"));
      list.replaceChildren();
      if (!files.length) {
        status.textContent = "Company catalogues will appear here when available.";
        return;
      }
      status.hidden = true;
      for (const file of files) {
        const path = "catalogues/parties/" + file.name;
        const { data: urlData } = bucket.getPublicUrl(path);
        let catalogueMeta = {};
        try {
          const metaUrl = bucket.getPublicUrl(path.replace(/\.pdf$/i, ".json")).data.publicUrl;
          const metaResponse = await fetch(metaUrl);
          if (metaResponse.ok) catalogueMeta = await metaResponse.json();
        } catch (_) {}
        const card = document.createElement("article");
        card.className = "party-catalogue-card";
        const heading = document.createElement("h3");
        heading.textContent = catalogueMeta.companyName || safeName(file.name);
        const description = document.createElement("p");
        description.className = "muted";
        description.textContent = catalogueMeta.description || "View the company product catalogue PDF.";
        description.style.cssText = "line-height:1.5;margin:0 0 14px";
        const actions = document.createElement("div");
        actions.className = "party-catalogue-actions";
        const view = document.createElement("a");
        view.href = urlData.publicUrl;
        view.target = "_blank";
        view.rel = "noopener";
        view.textContent = "View PDF";
        view.className = "cta";
        const download = document.createElement("a");
        download.href = urlData.publicUrl;
        download.target = "_blank";
        download.rel = "noopener";
        download.download = file.name;
        download.textContent = "Download";
        download.className = "secondary";
        actions.append(view, download);
        card.append(heading, description, actions);
        list.append(card);
      }
    } catch (error) {
      status.textContent = "Could not load company catalogues. Please refresh and try again.";
      console.error("Party catalogue loading failed:", error);
    }
  }
  load();
})();