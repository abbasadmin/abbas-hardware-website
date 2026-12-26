document.getElementById("year").textContent = new Date().getFullYear();
const configured = window.SUPABASE_URL && !window.SUPABASE_URL.includes("PASTE_") && window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("PASTE_");
const list = document.getElementById("product-list");
if (!configured) { list.innerHTML = '<p class="empty">Product catalogue is being set up. Please contact Abbas Hardware for current prices.</p>'; }
else {
 const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
 db.from("products").select("*").order("created_at",{ascending:false}).then(({data,error})=>{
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
  const modal = document.createElement("div");
  modal.className = "product-modal";
  modal.id = "product-modal";
  modal.setAttribute("aria-hidden","true");
  modal.innerHTML = '<div class="product-modal-backdrop" data-close-modal></div><div class="product-modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-product-name"><button class="modal-close" type="button" aria-label="Close">×</button><div id="modal-product-content"></div></div>';
  document.body.appendChild(modal);
  const closeModal=()=>{modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");};
  const logProductEvent=(p,eventType)=>{
   db.from("product_clicks").insert({product_id:p.id,product_name:p.name,event_type:eventType}).then(({error})=>{
    if(error) console.warn("Product event could not be recorded:",error.message);
   });
  };
  const openProduct=(p)=>{
   logProductEvent(p,"product_view");
   const details=[p.brand,p.category].filter(Boolean).join(" · ");
   const message="Hi Abbas Hardware, I am interested in this product.\\nProduct: "+p.name+(details?"\\nBrand/Category: "+details:"")+"\\nPlease share the price and availability.";
   const stockText=p.stock_status==="out_of_stock"?"Out of Stock":"In Stock";
   const stockClass=p.stock_status==="out_of_stock"?"out-of-stock":"in-stock";
   document.getElementById("modal-product-content").innerHTML=`${p.photo_url?`<div class="product-image-frame modal-image-frame"><img class="modal-product-image" src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}"></div>`:''}<h2 id="modal-product-name">${escapeHtml(p.name)}</h2><p>${escapeHtml(p.brand||"")}${p.category?" · "+escapeHtml(p.category):""}</p>${stockBadge(p)}${p.description ? `<div class="product-description"><h3>Product description</h3><p>${escapeHtml(p.description)}</p></div>` : ""}${renderPrice(p,true)}<p class="modal-note">Stock status: <span class="stock-badge ${stockClass}">${stockText}</span>. For latest availability and price, contact Abbas Hardware.</p><a class="cta" id="product-whatsapp-enquiry" href="https://wa.me/918072139638?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">Enquire on WhatsApp</a>`;
   document.getElementById("product-whatsapp-enquiry").addEventListener("click",()=>logProductEvent(p,"whatsapp_enquiry"));
   modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");
  };
  list.addEventListener("click",e=>{const card=e.target.closest("[data-product-index]");if(card)openProduct(data[Number(card.dataset.productIndex)]);});
  list.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-product-index]")){e.preventDefault();openProduct(data[Number(e.target.dataset.productIndex)]);}});
  modal.addEventListener("click",e=>{if(e.target.matches("[data-close-modal],.modal-close"))closeModal();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();});
 });
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}