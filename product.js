document.getElementById("year").textContent = new Date().getFullYear();
const detail = document.getElementById("product-detail");
const navigation = document.getElementById("product-navigation");
const id = new URLSearchParams(location.search).get("id") || (location.pathname.startsWith("/product/") ? decodeURIComponent(location.pathname.split("/").pop()) : null);
const escapeProductText = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function loadProductPage() {
  if (!id) { detail.textContent = "Product not found."; return; }
  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) { detail.textContent = "Catalogue unavailable."; return; }
  const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  const { data: p, error } = await db.from("products").select("*").eq("id", id).maybeSingle();
  if (error) { if (!detail.querySelector("h1")) detail.textContent = "Catalogue temporarily unavailable."; return; }
  if (!p) { detail.textContent = "Product not found."; return; }
  const esc = escapeProductText;
  document.title = p.name + " | Abbas Hardware";
  const price = Number(p.price), discount = Number(p.discount_percent);
  const money = n => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const showPrice = String(p.brand||"").trim().toLowerCase() !== "hablo";
  const priceHtml = !showPrice ? "" : discount > 0 && discount <= 100
    ? '<span class="offer-price"><span class="discount-badge">' + discount + '% off</span><del>' + money(price) + '</del><strong>' + money(Math.round(price*(100-discount))/100) + '</strong></span>'
    : '<strong>' + money(price) + '</strong>';
  const message = "Hi Abbas Hardware, I am interested in " + p.name + ". Please share the price and availability.";
  detail.innerHTML = '<div class="product-detail-grid"><div class="product-image-frame detail-image-frame">' +
    (p.photo_url ? '<img decoding="async" fetchpriority="high" src="' + esc(p.photo_url) + '" alt="' + esc(p.name) + '">' : '<div class="product-no-image">No image</div>') +
    '</div><div class="product-detail-copy"><p class="eyebrow">' + esc([p.brand,p.category].filter(Boolean).join(" · ")) +
    '</p><h1>' + esc(p.name) + '</h1><span class="stock-badge ' + (p.stock_status === "out_of_stock" ? "out-of-stock" : "in-stock") +
    '">' + (p.stock_status === "out_of_stock" ? "Out of Stock" : "In Stock") + '</span>' + (showPrice ? '<div class="detail-price">' + priceHtml + '</div>' : '') +
    '</div><div class="product-description"><h2>Product description</h2><p>' + esc(p.description || "Contact us for product details.") +
    '</p></div><div class="detail-actions"><button type="button" class="cta" id="download-product">Download product PDF</button>' +
    '<a class="cta" id="detail-whatsapp" target="_blank" rel="noopener" href="https://wa.me/918072139638?text=' + encodeURIComponent(message) + '">Enquire on WhatsApp</a></div></div></div>';
  document.getElementById("download-product").addEventListener("click", e => downloadCataloguePdf([p], "Abbas-Hardware-Product.pdf", e.currentTarget));
  const log = event_type => db.from("product_clicks").insert({ product_id:p.id, product_name:p.name, event_type }).then(({error}) => { if(error) console.warn(error.message); });
  log("product_view");
  document.getElementById("detail-whatsapp").addEventListener("click", () => log("whatsapp_enquiry"));
  loadNavigation(db).catch(() => {});
}
async function loadNavigation(db) {
  const [previous, next] = await Promise.all([
    db.from("products").select("id").lt("id", id).order("id", { ascending: false }).limit(1),
    db.from("products").select("id").gt("id", id).order("id", { ascending: true }).limit(1)
  ]);
  const link = (row, label) => row ? '<a class="cta" href="/product/' + encodeURIComponent(row.id) + '">' + label + '</a>' : '';
  navigation.innerHTML = link(previous.data?.[0], "← Previous product") + link(next.data?.[0], "Next product →");
}
loadProductPage().catch(() => { if (!detail.querySelector("h1")) detail.textContent = "Catalogue temporarily unavailable."; });
