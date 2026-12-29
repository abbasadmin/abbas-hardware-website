document.getElementById("year").textContent = new Date().getFullYear();

async function loadCompanyAdvertisement(db) {
 try {
  const {data,error}=await db.from("advertisement_videos").select("company_name,description,storage_path,start_seconds,end_seconds").eq("enabled",true).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(error||!data)return;
  const url=db.storage.from("product-images").getPublicUrl(data.storage_path).data.publicUrl;
  const host=document.querySelector(".hero") || document.querySelector("main") || document.body;
  const section=document.createElement("section");
  section.className="company-ad-video";
  section.style.cssText="max-width:1120px;margin:22px auto;padding:0 20px";
  const heading=document.createElement("h2");
  heading.textContent=data.company_name+" · Advertisement";
  heading.style.cssText="font-size:clamp(18px,3vw,24px);margin:0 0 10px;color:#102b43";
  const video=document.createElement("video");
  video.src=url;video.controls=true;video.autoplay=true;video.muted=true;video.playsInline=true;video.preload="metadata";
  video.style.cssText="display:block;width:100%;max-height:520px;object-fit:contain;background:#080808;border-radius:12px";
  const start=Math.max(0,Number(data.start_seconds)||0),end=Number(data.end_seconds)||0;
  video.addEventListener("loadedmetadata",()=>{video.currentTime=Math.min(start,Math.max(0,video.duration-.1));video.play().catch(()=>{});});
  video.addEventListener("timeupdate",()=>{if(end>start&&video.currentTime>=end){video.pause();video.currentTime=start;}});
  const desc=document.createElement("p");desc.textContent=data.description||"";desc.style.cssText="color:#64748b;margin:8px 0 0";
  section.append(heading,video);if(data.description)section.append(desc);
  host.parentNode.insertBefore(section,host);
 } catch (_) {}
}
const configured = window.SUPABASE_URL && !window.SUPABASE_URL.includes("PASTE_") && window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("PASTE_");
const list = document.getElementById("product-list");
if (!configured) { list.innerHTML = '<p class="empty">Product catalogue is being set up. Please contact Abbas Hardware for current prices.</p>'; }
else {
 const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
 void loadCompanyAdvertisement(db);
 fetchCatalogueProducts(db,"id,name,brand,category,description,price,discount_percent,photo_url,stock_status").then(({data,error})=>{
  if(error){list.textContent="Catalogue temporarily unavailable.";return;}
  if(!data || !data.length){list.innerHTML='<p class="empty">Products will be added soon.</p>';return;}
  const searchInput=document.getElementById("product-search");
  const brandFilter=document.getElementById("brand-filter");
  const brandList=document.getElementById("brand-list");
  const categoryFilter=document.getElementById("category-filter");
  const categories=[...new Set(data.map(p=>String(p.category||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  categories.forEach(category=>categoryFilter.add(new Option(category,"c:"+category)));
  if(data.some(p=>!String(p.category||"").trim()))categoryFilter.add(new Option("Uncategorized","none"));
  const brands=[...new Set(data.map(p=>(p.brand||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  brandFilter.innerHTML='<option value="">All brands</option>'+brands.map(b=>'<option value="'+escapeHtml(b)+'">'+escapeHtml(b)+'</option>').join("");
  brandList.innerHTML=brands.map(b=>'<button type="button" class="brand-chip" data-brand="'+escapeHtml(b)+'">'+escapeHtml(b)+'</button>').join("");
  const stockBadge=(p)=>p.stock_status==="out_of_stock"?'<span class="stock-badge out-of-stock">Out of Stock</span>':'<span class="stock-badge in-stock">In Stock</span>';
  const renderPrice=(p,modal=false)=>{
   const price=Number(p.price), percent=Number(p.discount_percent);
   const valid=Number.isFinite(price)&&price>=0&&Number.isFinite(percent)&&percent>0&&percent<=100;
   const format=n=>"₹"+n.toLocaleString("en-IN",{maximumFractionDigits:2});
   const cls=modal?"modal-product-price":"";
   return !String(p.brand||"").trim().toLowerCase().includes("hablo")&&valid?`<span class="offer-price"><span class="discount-badge">${percent}% off</span><del>${format(price)}</del><strong class="${cls}">${format(Math.round(price*(100-percent))/100)}</strong></span>`:(String(p.brand||"").trim().toLowerCase()==="hablo"? "":`<strong class="${cls}">${format(price)}</strong>`);
  };
  const pageSize=40;
  const readPage=()=>Math.max(1,Math.floor(Number(new URL(location.href).searchParams.get("cataloguePage"))||1));
  let page=readPage();
  const topPager=document.createElement("div"),bottomPager=document.createElement("div");
  topPager.className=bottomPager.className="catalogue-pagination";
  list.before(topPager); list.after(bottomPager);
  const writePage=(mode)=>{
   const url=new URL(location.href);
   if(page===1)url.searchParams.delete("cataloguePage");else url.searchParams.set("cataloguePage",String(page));
   history[mode+"State"]({cataloguePage:page},"",url);
  };
  const drawPager=(total)=>{
   const pages=Math.max(1,Math.ceil(total/pageSize));
   const first=total?(page-1)*pageSize+1:0,last=Math.min(page*pageSize,total);
   const numbers=[...new Set([1,page-1,page,page+1,pages].filter(n=>n>=1&&n<=pages))].sort((a,b)=>a-b);
   let buttons='<button type="button" data-page="'+(page-1)+'" '+(page===1?'disabled':'')+'>← Previous</button>';
   numbers.forEach((n,i)=>{if(i&&n>numbers[i-1]+1)buttons+='<span class="page-gap">…</span>';
    buttons+='<button type="button" data-page="'+n+'" '+(n===page?'aria-current="page"':'')+'>'+n+'</button>';});
   buttons+='<button type="button" data-page="'+(page+1)+'" '+(page===pages?'disabled':'')+'>Next →</button>';
   const html='<p class="page-count" aria-live="polite">Showing '+first+'–'+last+' of '+total+' products</p>'+(pages>1?'<nav class="page-buttons" aria-label="Catalogue pages">'+buttons+'</nav>':'');
   topPager.innerHTML=bottomPager.innerHTML=html;
  };
  const renderProducts=()=>{
   const term=(searchInput?.value||"").trim().toLowerCase();
   const brand=brandFilter?.value||"";
   const category=categoryFilter?.value||"";
   const filtered=data.filter(p=>(!brand||String(p.brand||"").trim()===brand)&&(!category||(category==="none"?!String(p.category||"").trim():category==="c:"+String(p.category||"").trim()))&&(!term||[p.name,p.brand,p.category,p.description].some(v=>String(v||"").toLowerCase().includes(term))));
   page=Math.min(page,Math.max(1,Math.ceil(filtered.length/pageSize)));
   drawPager(filtered.length);
   list.innerHTML=filtered.slice((page-1)*pageSize,page*pageSize).map(p=>{return `<a class="product product-card" href="/product/${encodeURIComponent(p.id)}" aria-label="View ${escapeHtml(p.name)}"><div class="product-image-frame">${p.photo_url?`<img src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async">`:'<div class="product-no-image">No image</div>'}</div>${stockBadge(p)}<h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.brand||"")}${p.category?" · "+escapeHtml(p.category):""}</p>${renderPrice(p)}${p.description?`<p class="product-card-description">${escapeHtml(p.description)}</p>`:""}<span class="view-product">View details ↗</span></a>`}).join("")||'<p class="empty">No matching products found.</p>';
  };
  const resetPage=()=>{page=1;writePage("replace");renderProducts();};
  searchInput?.addEventListener("input",resetPage);
  brandFilter?.addEventListener("change",resetPage);
  categoryFilter?.addEventListener("change",resetPage);
  brandList?.addEventListener("click",e=>{const b=e.target.closest("[data-brand]");if(b){brandFilter.value=b.dataset.brand;resetPage();}});
  [topPager,bottomPager].forEach(pager=>pager.addEventListener("click",e=>{const button=e.target.closest("[data-page]");if(!button||button.disabled)return;const next=Number(button.dataset.page);if(next===page)return;page=next;writePage("push");renderProducts();document.getElementById("products").scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}));
  window.addEventListener("popstate",()=>{page=readPage();renderProducts();});
  renderProducts();
  const pdfButton=document.getElementById("download-catalogue");
  if(pdfButton){
   pdfButton.disabled=false;
   pdfButton.addEventListener("click",async()=>{
    const label=pdfButton.textContent;
    pdfButton.disabled=true;pdfButton.textContent="Loading catalogue…";
    try{
     const full=await fetchCatalogueProducts(db);
     if(full.error||!full.data)throw new Error("Could not load catalogue.");
     pdfButton.disabled=false;pdfButton.textContent=label;
     await downloadCataloguePdf(full.data,"Abbas-Hardware-Catalogue.pdf",pdfButton);
    }catch(error){alert(error.message||"Could not create PDF.");}
    finally{pdfButton.disabled=false;pdfButton.textContent=label;}
   });
  }
 });
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}