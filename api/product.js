const { origin, products, escape: esc, productUrl } = require("../lib/catalogue");
function safeImage(value) {
  try { const u = new URL(value); return /^https?:$/.test(u.protocol) ? u.href : ""; } catch { return ""; }
}
function page(p) {
  const url = productUrl(p.id);
  const title = p.name + " | Abbas Hardware, Vadapalani";
  const description = String(p.description || [p.name, p.brand, p.category, "Available from Abbas Hardware in Vadapalani, Chennai."].filter(Boolean).join(" · ")).replace(/\s+/g, " ").slice(0, 160);
  const image = safeImage(p.photo_url);
  const price = Number(p.price), discount = Number(p.discount_percent);
  const hasPrice = p.price !== null && p.price !== "" && Number.isFinite(price) && price >= 0;
  const finalPrice = discount > 0 && discount <= 100 ? Math.round(price * (100 - discount)) / 100 : price;
  const schema = { "@context":"https://schema.org", "@type":"Product", name:p.name, description:description, url:url };
  if (image) schema.image = [image];
  if (p.brand) schema.brand = { "@type":"Brand", name:p.brand };
  if (p.category) schema.category = p.category;
  if (hasPrice) schema.offers = { "@type":"Offer", url:url, price:finalPrice, priceCurrency:"INR", availability:"https://schema.org/" + (p.stock_status === "out_of_stock" ? "OutOfStock" : "InStock") };
  const json = JSON.stringify(schema).replace(/</g, "\\u003c");
  const whatsapp = "https://wa.me/918072139638?text=" + encodeURIComponent("Hi Abbas Hardware, please share price and availability for " + p.name);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(title) + '</title><meta name="description" content="' + esc(description) + '">' +
    '<link rel="canonical" href="' + esc(url) + '"><meta property="og:type" content="product"><meta property="og:title" content="' + esc(title) + '">' +
    '<meta property="og:description" content="' + esc(description) + '"><meta property="og:url" content="' + esc(url) + '">' +
    (image ? '<meta property="og:image" content="' + esc(image) + '">' : '') +
    '<script type="application/ld+json">' + json + '</script><link rel="icon" href="/abbas-hardware-icon.svg"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/industrial-theme.css"></head><body>' +
    '<header><div class="top">Vadapalani, Chennai · Abbas Hardware</div><nav><a class="brand" href="/"><b>AH</b><span>ABBAS HARDWARE<small>PRODUCT CATALOGUE</small></span></a><div class="navlinks"><a href="/#products">All products</a><a href="/#contact">Contact</a></div></nav></header>' +
    '<main class="section product-page"><a class="view-product" href="/#products">← Back to catalogue</a><div id="product-detail" aria-live="polite">' +
    '<div class="product-detail-grid"><div class="product-image-frame detail-image-frame">' + (image ? '<img src="' + esc(image) + '" alt="' + esc(p.name) + '">' : 'No image') +
    '</div><div class="product-detail-copy"><p class="eyebrow">' + esc([p.brand,p.category].filter(Boolean).join(" · ")) + '</p><h1>' + esc(p.name) + '</h1>' +
    (hasPrice ? '<p class="detail-price">₹' + esc(finalPrice.toLocaleString("en-IN")) + '</p>' : '') +
    '<h2>Product description</h2><p>' + esc(p.description || "Contact us for product details.") + '</p><a class="cta" href="' + esc(whatsapp) + '">Enquire on WhatsApp</a></div></div></div>' +
    '<div id="product-navigation" class="product-navigation"></div></main><footer>© Abbas Hardware, Vadapalani</footer>' +
    '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script><script src="/config.js"></script><script src="https://cdn.jsdelivr.net/npm/jspdf@3.0.3/dist/jspdf.umd.min.js"></script><script src="/catalogue-pdf.js"></script><script src="/product.js"></script></body></html>';
}
module.exports = async (req, res) => {
  const id = String(req.query.id || "");
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) { res.status(404).send("Product not found"); return; }
  try {
    const rows = await products({ select:"*", id:"eq." + id, limit:"1" });
    if (!rows.length) { res.status(404).send("Product not found"); return; }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(200).send(page(rows[0]));
  } catch {
    res.setHeader("Retry-After", "60");
    res.status(503).send("Catalogue temporarily unavailable");
  }
};
