document.getElementById("year").textContent=new Date().getFullYear();
const knownBrands=["Sleek","Faber","Hettich","Jolly","Ebco","Europa","Fevicol","Ozone","Sris Ma Fils","Godrej","Hardwyn","Dorma","Qubn","HABLO"];
const grid=document.getElementById("brand-directory-grid");
const section=document.getElementById("brand-products-section");
const productGrid=document.getElementById("brand-products");
const title=document.getElementById("selected-brand-title");
const configured=window.SUPABASE_URL&&!window.SUPABASE_URL.includes("PASTE_")&&window.SUPABASE_ANON_KEY&&!window.SUPABASE_ANON_KEY.includes("PASTE_");
const escapeHtml=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let products=[];
function showBrand(brand){
 title.textContent=brand;
 const matches=products.filter(p=>(p.brand||"").trim().toLowerCase()===brand.toLowerCase());
 productGrid.innerHTML=matches.map(p=>`<article class="product product-card">${p.photo_url?`<img src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}" loading="lazy">`:'<div class="product-no-image">No image</div>'}<span class="stock-badge ${p.stock_status==="out_of_stock"?"out-of-stock":"in-stock"}">${p.stock_status==="out_of_stock"?"Out of Stock":"In Stock"}</span><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.category||"")}</p>${brand.toLowerCase()==="hablo"?"":`<strong>₹${Number(p.price).toLocaleString("en-IN")}</strong>`}<p class="product-description">${escapeHtml(p.description||"")}</p><a class="view-product" href="https://wa.me/918072139638?text=${encodeURIComponent("Hi Abbas Hardware, I am interested in "+p.name+" ("+brand+"). Please share details and availability.")}" target="_blank" rel="noopener">Enquire on WhatsApp ↗</a></article>`).join("")||'<p class="empty">Products for this brand have not been added to the online catalogue yet. Please contact Abbas Hardware for details.</p>';
 section.hidden=false;
 section.scrollIntoView({behavior:"smooth",block:"start"});
}
function renderBrands(){
 grid.innerHTML=knownBrands.map(b=>`<button type="button" class="brand-logo-tile" data-brand="${escapeHtml(b)}" aria-label="View ${escapeHtml(b)} products"><span class="brand-wordmark">${escapeHtml(b)}</span></button>`).join("");
}
renderBrands();
grid.addEventListener("click",e=>{const tile=e.target.closest("[data-brand]");if(tile)showBrand(tile.dataset.brand);});
document.getElementById("clear-brand").addEventListener("click",()=>{section.hidden=true;window.scrollTo({top:0,behavior:"smooth"});});
if(configured){
 const db=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
 db.from("products").select("*").order("created_at",{ascending:false}).then(({data,error})=>{
  if(error){productGrid.innerHTML='<p class="empty">Catalogue temporarily unavailable. Please try again later.</p>';return;}
  products=data||[];
 });
}else{productGrid.innerHTML='<p class="empty">Product catalogue is being set up. Please contact Abbas Hardware.</p>';}
