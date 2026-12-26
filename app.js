document.getElementById("year").textContent = new Date().getFullYear();
const configured = window.SUPABASE_URL && !window.SUPABASE_URL.includes("PASTE_") && window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("PASTE_");
const list = document.getElementById("product-list");
if (!configured) { list.innerHTML = '<p class="empty">Product catalogue is being set up. Please contact Abbas Hardware for current prices.</p>'; }
else {
 const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
 fetchCatalogueProducts(db).then(({data,error})=>{
  if(error){list.textContent="Catalogue temporarily unavailable.";return;}
  if(!data || !data.length){list.innerHTML='<p class="empty">Products will be added soon.</p>';return;}
  const searchInput=document.getElementById("product-search");
  const brandFilter=document.getElementById("brand-filter");
  const brandList=document.getElementById("brand-list");
  const brands=[...new Set(data.map(p=>(p.brand||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  brandFilter.innerHTML='<option value="">All brands</option>'+brands.map(b=>'<option value="'+escapeHtml(b)+'">'+escapeHtml(b)+'</option>').join("");
  brandList.innerHTML=brands.map(b=>'<button type="button" class="brand-chip" data-brand="'+escapeHtml(b)+'">'+escapeHtml(b)+'</button>').join("");
  const stockBadge=(p)=>p.stock_status==="out_of_stock"?'<span class="stock-badge out-of-stock">Out of Stock</span>':'<span class="stock-badge in-stock">In Stock</span>';
  const renderPrice=(p,modal=false)=>{
   const price=Number(p.price), percent=Number(p.discount_percent);
   const valid=Number.isFinite(price)&&price>=0&&Number.isFinite(percent)&&percent>0&&percent<=100;
   const format=n=>"₹"+n.toLocaleString("en-IN",{maximumFractionDigits:2});
   const cls=modal?"modal-product-price":"";
   return valid?`<span class="offer-price"><span class="discount-badge">${percent}% off</span><del>${format(price)}</del><strong class="${cls}">${format(Math.round(price*(100-percent))/100)}</strong></span>`:`<strong class="${cls}">${format(price)}</strong>`;
  };
  const renderProducts=()=>{
   const term=(searchInput?.value||"").trim().toLowerCase();
   const brand=brandFilter?.value||"";
   const filtered=data.filter(p=>(!brand||(p.brand||"")===brand)&&(!term||[p.name,p.brand,p.category].some(v=>String(v||"").toLowerCase().includes(term))));
   list.innerHTML=filtered.map(p=>{const i=data.indexOf(p);return `<article class="product product-card" tabindex="0" role="button" aria-label="View ${escapeHtml(p.name)}" data-product-index="${i}"><div class="product-image-frame">${p.photo_url?`<img src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}" loading="lazy">`:'<div class="product-no-image">No image</div>'}</div>${stockBadge(p)}<h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.brand||"")}${p.category?" · "+escapeHtml(p.category):""}</p>${renderPrice(p)}<span class="view-product">View details ↗</span></article>`}).join("")||'<p class="empty">No matching products found.</p>';
  };
  searchInput?.addEventListener("input",renderProducts);
  brandFilter?.addEventListener("change",renderProducts);
  brandList?.addEventListener("click",e=>{const b=e.target.closest("[data-brand]");if(b){brandFilter.value=b.dataset.brand;renderProducts();}});
  renderProducts();
  const pdfButton=document.getElementById("download-catalogue");
  if(pdfButton){
   pdfButton.disabled=false;
   pdfButton.addEventListener("click",()=>downloadCataloguePdf(data,"Abbas-Hardware-Catalogue.pdf",pdfButton));
  }
  const openProduct=p=>{location.href="product.html?id="+encodeURIComponent(p.id);};
  list.addEventListener("click",e=>{const card=e.target.closest("[data-product-index]");if(card)openProduct(data[Number(card.dataset.productIndex)]);});
  list.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-product-index]")){e.preventDefault();openProduct(data[Number(e.target.dataset.productIndex)]);}});
 });
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}