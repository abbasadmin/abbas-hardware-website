document.getElementById("year").textContent = new Date().getFullYear();
const configured = window.SUPABASE_URL && !window.SUPABASE_URL.includes("PASTE_") && window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("PASTE_");
const list = document.getElementById("product-list");
if (!configured) { list.innerHTML = '<p class="empty">Product catalogue is being set up. Please contact Abbas Hardware for current prices.</p>'; }
else {
 const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
 db.from("products").select("*").order("created_at",{ascending:false}).then(({data,error})=>{
  if(error){list.textContent="Catalogue temporarily unavailable.";return;}
  if(!data || !data.length){list.innerHTML='<p class="empty">Products will be added soon.</p>';return;}
  list.innerHTML=data.map((p,i)=>`<article class="product product-card" tabindex="0" role="button" aria-label="View ${escapeHtml(p.name)}" data-product-index="${i}">${p.photo_url?`<img src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}" loading="lazy">`:'<div class="product-no-image">No image</div>'}<h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.brand||"")}${p.category?" · "+escapeHtml(p.category):""}</p><strong>₹${Number(p.price).toLocaleString("en-IN")}</strong><span class="view-product">View details ↗</span></article>`).join("");
  const modal = document.createElement("div");
  modal.className = "product-modal";
  modal.id = "product-modal";
  modal.setAttribute("aria-hidden","true");
  modal.innerHTML = '<div class="product-modal-backdrop" data-close-modal></div><div class="product-modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-product-name"><button class="modal-close" type="button" aria-label="Close">×</button><div id="modal-product-content"></div></div>';
  document.body.appendChild(modal);
  const closeModal=()=>{modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");};
  const logProductEvent=(p,eventType)=>{
   // Store anonymous product-interest events; no customer identity or personal data is collected.
   db.from("product_clicks").insert({product_id:p.id,product_name:p.name,event_type:eventType}).then(({error})=>{
    if(error) console.warn("Product event could not be recorded:",error.message);
   });
  };
  const openProduct=(p)=>{
   logProductEvent(p,"product_view");
   const details=[p.brand,p.category].filter(Boolean).join(" · ");
   const message="Hi Abbas Hardware, I am interested in this product.\nProduct: "+p.name+(details?"\nBrand/Category: "+details:"")+"\nPlease share the price and availability.";
   document.getElementById("modal-product-content").innerHTML=`${p.photo_url?`<img class="modal-product-image" src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}">`:''}<h2 id="modal-product-name">${escapeHtml(p.name)}</h2><p>${escapeHtml(p.brand||"")}${p.category?" · "+escapeHtml(p.category):""}</p><strong class="modal-product-price">₹${Number(p.price).toLocaleString("en-IN")}</strong><p class="modal-note">For availability and latest price, contact Abbas Hardware.</p><a class="cta" id="product-whatsapp-enquiry" href="https://wa.me/918072139638?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">Enquire on WhatsApp</a>`;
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