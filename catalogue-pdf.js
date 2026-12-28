let pdfLibraryPromise;
function loadPdfLibrary() {
  if (window.jspdf?.jsPDF) return Promise.resolve();
  if (!pdfLibraryPromise) {
    pdfLibraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/jspdf@3.0.3/dist/jspdf.umd.min.js";
      script.onload = () => window.jspdf?.jsPDF ? resolve() : reject(new Error("PDF library unavailable."));
      script.onerror = () => { script.remove(); reject(new Error("PDF library could not load. Please try again.")); };
      document.head.appendChild(script);
    }).catch(error => { pdfLibraryPromise = null; throw error; });
  }
  return pdfLibraryPromise;
}
// Create downloadable product sheets and the full catalogue in the browser.
async function downloadCataloguePdf(products, filename, button) {
  const original = button?.textContent;
  if (button) { button.disabled = true; button.textContent = "Preparing PDF…"; }
  try {
    await loadPdfLibrary();
    if (!products.length) throw new Error("No products available to download.");
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const width = 174;
    let y = 0;
    function header() {
      doc.setFillColor(32, 33, 36); doc.rect(0, 0, 210, 25, "F");
      doc.setTextColor(255, 155, 67); doc.setFont("helvetica", "bold"); doc.setFontSize(16);
      doc.text("ABBAS HARDWARE", 18, 12);
      doc.setTextColor(240, 240, 240); doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text("Vadapalani, Chennai | Product catalogue", 18, 19);
      y = 34;
    }
    function nextPage() { doc.addPage(); header(); }
    function room(h) { if (y + h > 278) nextPage(); }
    function write(value, size, bold = false) {
      const s = String(value || "").replace(/₹/g, "INR ").replace(/[–—]/g, "-").replace(/·/g, "|");
      doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(32, 38, 45);
      const lines = doc.splitTextToSize(s, width);
      for (const line of lines) {
        room(size * .46 + 2);
        if (/[^\x20-\x7e\xa0-\xff]/.test(line)) {
          const canvas = document.createElement("canvas");
          canvas.width = 1044; canvas.height = Math.ceil((size * .46 + 2) * 6);
          const ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#20262d"; ctx.font = (bold ? "bold " : "") + (size * 2.12) + "px sans-serif";
          ctx.textBaseline = "middle"; ctx.fillText(line, 0, canvas.height / 2, canvas.width);
          doc.addImage(canvas.toDataURL("image/png"), "PNG", 18, y, width, canvas.height / 6);
          y += canvas.height / 6;
        } else { doc.text(line, 18, y + size * .36); y += size * .46 + 2; }
      }
    }
    function photo(url) {
      return new Promise(resolve => {
        if (!url) { resolve(null); return; }
        const img = new Image(); img.crossOrigin = "anonymous";
        let done = false;
        const finish = value => { if (!done) { done = true; clearTimeout(timer); resolve(value); } };
        const timer = setTimeout(() => finish(null), 3500);
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas"); canvas.width = 480; canvas.height = 360;
            const ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 480, 360);
            const scale = Math.min(480 / img.naturalWidth, 360 / img.naturalHeight);
            const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
            ctx.drawImage(img, (480-w)/2, (360-h)/2, w, h);
            finish(canvas.toDataURL("image/jpeg", .8));
          } catch { finish(null); }
        };
        img.onerror = () => finish(null); img.src = url;
      });
    }
    header();
    for (let i = 0; i < products.length; i += 4) {
      const batch = products.slice(i, i + 4);
      const photos = await Promise.all(batch.map(p => photo(p.photo_url)));
      for (let j = 0; j < batch.length; j++) {
        const p = batch[j];
        room(photos[j] ? 53 : 20);
        write(p.name, 14, true);
        if (p.brand || p.category) write([p.brand, p.category].filter(Boolean).join(" | "), 10);
        if (photos[j]) {
          room(38); doc.addImage(photos[j], "JPEG", 18, y, 48, 36); y += 38;
        }
        const price = Number(p.price), discount = Number(p.discount_percent);
        const money = n => "INR " + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
        write(discount > 0 && discount <= 100
          ? "Original " + money(price) + " | " + discount + "% off | Offer " + money(Math.round(price * (100-discount))/100)
          : "Price: " + money(price), 11, true);
        write(p.stock_status === "out_of_stock" ? "Out of stock" : "In stock", 10);
        if (p.description) write(p.description, 10);
        room(6); doc.setDrawColor(210, 214, 218); doc.line(18, y + 2, 192, y + 2); y += 7;
      }
      if (button) button.textContent = "Preparing PDF " + Math.min(i+4, products.length) + "/" + products.length + "…";
    }
    const pages = doc.getNumberOfPages();
    for (let n = 1; n <= pages; n++) {
      doc.setPage(n); doc.setFontSize(8); doc.setTextColor(110, 110, 110);
      doc.text("Abbas Hardware | Page " + n + " of " + pages, 18, 288);
    }
    doc.save(filename);
  } catch (error) { alert(error.message || "Could not create PDF."); }
  finally { if (button) { button.disabled = false; button.textContent = original; } }
}

async function fetchCatalogueProducts(db, fields = "*") {
  const data = [];
  for (let start = 0; ; start += 500) {
    const result = await db.from("products").select(fields)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(start, start + 499);
    if (result.error) return { data: null, error: result.error };
    data.push(...result.data);
    if (result.data.length < 500) return { data, error: null };
  }
}


// Display the full company catalogue PDF uploaded from the admin panel.
(() => {
  const configured = window.SUPABASE_URL && !window.SUPABASE_URL.includes("PASTE_") &&
    window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("PASTE_");
  if (!configured || !window.supabase) return;
  const section = document.getElementById("company-catalogue");
  const status = document.getElementById("company-catalogue-status");
  const viewer = document.getElementById("company-catalogue-viewer");
  const download = document.getElementById("company-catalogue-download");
  const open = document.getElementById("company-catalogue-open");
  if (!viewer || !download || !open) return;
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  const { data } = db.storage.from("product-images").getPublicUrl("catalogues/company-catalogue.pdf");
  const titleUrl = db.storage.from("product-images").getPublicUrl("catalogues/company-catalogue-title.txt").data.publicUrl;
  const titleElement = document.getElementById("company-catalogue-title");
  fetch(titleUrl, { cache: "no-store" }).then(response => response.ok ? response.text() : "").then(title => { if (title.trim() && titleElement) { titleElement.textContent = title.trim().slice(0, 100); document.title = title.trim().slice(0, 100) + " | Abbas Hardware"; } }).catch(() => {});
  const url = data.publicUrl;
  fetch(url, { method: "HEAD", cache: "no-store" }).then(response => {
    if (!response.ok) return;
    if (section) section.hidden = false;
    viewer.hidden = false;
    if (status) status.hidden = true;
    viewer.src = url + "#view=FitH";
    download.href = url;
    open.href = url;
  }).catch(() => { if (status) status.textContent = "Could not load the catalogue. Please try again later."; });
})();
