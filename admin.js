
const $ = id => document.getElementById(id);

const valid = window.SUPABASE_URL &&
 !window.SUPABASE_URL.includes("PASTE_") &&
 window.SUPABASE_ANON_KEY &&
 !window.SUPABASE_ANON_KEY.includes("PASTE_");

let db = null;
let selectedImage = null;
let dashboardLoading = false;

async function openAdminDashboard() {
 $("login-panel").classList.add("hidden");
 $("dashboard").classList.remove("hidden");
 $("login-panel").style.display = "none";
 $("dashboard").style.display = "block";
 if (dashboardLoading) return;
 dashboardLoading = true;
 try {
  await Promise.allSettled([loadProducts(), loadProductInterest()]);
 } finally {
  dashboardLoading = false;
 }
}

if (valid && window.supabase && typeof window.supabase.createClient === "function") {
 db = window.supabase.createClient(
  window.SUPABASE_URL,
  window.SUPABASE_ANON_KEY
 );
} else if (!valid) {
 $("login-msg").textContent = "Setup required: connect Supabase first.";
} else {
 $("login-msg").textContent = "Login service did not load. Refresh this page and try again.";
}

// Register session handlers only when the Supabase client loaded successfully.
if (db) {
 db.auth.onAuthStateChange((_event, session) => {
  if (session) void openAdminDashboard();
 });
 db.auth.getSession().then(({ data, error }) => {
  if (!error && data && data.session) void openAdminDashboard();
 }).catch(error => {
  $("login-msg").textContent = "Could not check admin session: " + (error.message || "Please refresh.");
 });
}

// Image picker
const picker = document.createElement("input");
picker.type = "file";
picker.accept = "image/*";
picker.id = "product-image-file";

const imageLabel = document.createElement("label");
imageLabel.textContent = "Choose Product Image";
imageLabel.style.display = "block";
imageLabel.style.marginTop = "12px";

const preview = document.createElement("img");
preview.style.maxWidth = "150px";
preview.style.display = "none";
preview.style.marginTop = "10px";

$("photo").insertAdjacentElement("afterend", imageLabel);
imageLabel.insertAdjacentElement("afterend", picker);
picker.insertAdjacentElement("afterend", preview);

picker.addEventListener("change", () => {
 selectedImage = picker.files[0] || null;
 if (selectedImage) {
  preview.src = URL.createObjectURL(selectedImage);
  preview.style.display = "block";
 }
});

// Login
$("login-form").addEventListener("submit", async e => {
 e.preventDefault();
 const message = $("login-msg");
 if (!db) {
  message.textContent = "Login service is unavailable. Refresh the page and try again.";
  return;
 }
 const button = $("login-form").querySelector('button[type="submit"],button:not([type])');
 button.disabled = true;
 message.textContent = "Signing in…";
 try {
  const username = $("username").value.trim();
  if (!window.ADMIN_USERNAME || username.toLowerCase() !== window.ADMIN_USERNAME.toLowerCase()) {
   message.textContent = "Invalid username or password.";
   return;
  }
  const email = username + "@abbas-hardware.local";
  const { data, error } = await db.auth.signInWithPassword({
   email,
   password: $("password").value
  });
  if (error) {
   message.textContent = "Login failed: " + (error.message || "Check username and password.");
   return;
  }
  if (!data || !data.session) {
   message.textContent = "Login was not completed. Please try again.";
   return;
  }
  message.textContent = "Login successful. Opening admin panel…";
  await openAdminDashboard();
 } catch (error) {
  message.textContent = "Login error: " + (error && error.message ? error.message : "Please check your connection and try again.");
 } finally {
  button.disabled = false;
 }
});

$("logout").onclick = async () => {
 await db.auth.signOut();
 location.reload();
};

// Resize large phone photos before upload to avoid mobile network/time-out failures.
async function prepareUploadImage(file) {
 const maxSide = 1600;
 let source, width, height, cleanup = null;
 try {
  if (window.createImageBitmap) {
   source = await createImageBitmap(file);
   width = source.width;
   height = source.height;
  }
 } catch (_) {}
 if (!source) {
  source = new Image();
  const objectUrl = URL.createObjectURL(file);
  cleanup = () => URL.revokeObjectURL(objectUrl);
  source.src = objectUrl;
  await new Promise((resolve, reject) => {
   source.onload = resolve;
   source.onerror = () => reject(new Error("This photo format is not supported by this browser. Please choose a JPG or PNG photo."));
  });
  width = source.naturalWidth;
  height = source.naturalHeight;
 }
 try {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("Could not prepare this photo. Please try another JPG image.");
  return blob;
 } finally {
  if (source && typeof source.close === "function") source.close();
  if (cleanup) cleanup();
 }
}

// Save product and upload image
$("product-form").addEventListener("submit", async e => {
 e.preventDefault();

 const id = $("product-id").value;
 let photoUrl = $("photo").value.trim() || null;

 if (selectedImage) {
  if (!selectedImage.type.startsWith("image/")) {
   alert("Please select an image file.");
   return;
  }

  let imageBlob;
  try {
   imageBlob = await prepareUploadImage(selectedImage);
  } catch (prepareError) {
   alert(prepareError.message || "Could not prepare the selected photo.");
   return;
  }

  const filePath = Date.now() + "-" + Math.random().toString(36).slice(2) + ".jpg";

  let uploadError;
  try {
   const result = await db.storage
    .from("product-images")
    .upload(filePath, imageBlob, {
     contentType: "image/jpeg",
     cacheControl: "3600",
     upsert: false
    });
   uploadError = result.error;
  } catch (networkError) {
   alert("Image upload failed. Please check your mobile internet connection and try again. " + (networkError.message || ""));
   return;
  }

  if (uploadError) {
   alert("Image upload failed: " + uploadError.message);
   return;
  }

  const { data } = db.storage
   .from("product-images")
   .getPublicUrl(filePath);

  photoUrl = data.publicUrl;
 }

 const item = {
  name: $("name").value.trim(),
  brand: $("brand").value.trim(),
  category: $("category").value.trim(),
  description: $("description").value.trim(),
  price: Number($("price").value),
  discount_percent: Number($("discount-percent").value) || 0,
  photo_url: photoUrl,
  stock_status: $("stock-status").value
 };

 const result = id
  ? await db.from("products").update(item).eq("id", id)
  : await db.from("products").insert(item);

 if (result.error) {
  alert("Save failed: " + result.error.message);
  return;
 }

 clearForm();
 loadProducts();
});

// Clear form
$("cancel-edit").onclick = clearForm;

function clearForm() {
 $("product-form").reset();
 $("product-id").value = "";
 clearDescriptionHelper();
 selectedImage = null;
 preview.style.display = "none";
 preview.removeAttribute("src");
}

// Load products
async function loadProducts() {
 const { data, error } = await db
  .from("products")
  .select("*")
  .order("created_at", { ascending: false });

 if (error) {
  $("admin-products").textContent = error.message;
  return;
 }

 const options=$("category-options");
 options.replaceChildren(...[...new Set((data||[]).map(p=>String(p.category||"").trim()).filter(Boolean))].sort().map(c=>new Option(c,c)));
 $("select-products").checked=false;
 $("admin-products").innerHTML = (data || []).map(p =>
  `<div class="adminrow">
   <span><input type="checkbox" class="select-product" value="${esc(p.id)}" aria-label="Select ${esc(p.name)}"> <b>${esc(p.name)}</b> · ${esc(p.category||"Uncategorized")} · ₹${Number(p.price).toLocaleString("en-IN")} ${Number(p.discount_percent)>0 ? `· ${Number(p.discount_percent)}% off` : ""} · ${p.stock_status === "out_of_stock" ? "Out of Stock" : "In Stock"}</span>
   <span>
    <button class="secondary" data-edit="${p.id}">Edit</button>
    <button class="danger" data-del="${p.id}">Delete</button>
   </span>
  </div>`
 ).join("") || "No products yet.";

 $("admin-products").querySelectorAll("[data-edit]")
  .forEach(b => b.onclick = () => {
   const p = data.find(x => String(x.id) === b.dataset.edit);

   clearDescriptionHelper();
   $("product-id").value = p.id;
   $("name").value = p.name;
   $("brand").value = p.brand || "";
   $("category").value = p.category || "";
   $("description").value = p.description || "";
   $("price").value = p.price;
   $("discount-percent").value = p.discount_percent || 0;
   $("photo").value = p.photo_url || "";
   $("stock-status").value = p.stock_status || "in_stock";

   selectedImage = null;
picker.value = "";

if (p.photo_url) {
 preview.src = p.photo_url;
 preview.style.display = "block";
} else {
 preview.style.display = "none";
 preview.removeAttribute("src");
}
   window.scrollTo(0, 0);
  });

 $("admin-products").querySelectorAll("[data-del]")
  .forEach(b => b.onclick = async () => {
   if (confirm("Delete this product?")) {
    const { error } = await db.from("products")
     .delete().eq("id", b.dataset.del);

    if (error) alert(error.message);
    else loadProducts();
   }
  });
}

function esc(s) {
 return String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
 }[c]));
}



// Product interest report: views and WhatsApp enquiry-button clicks.
async function loadProductInterest() {
 const target = $("product-interest");
 if (!target) return;
 target.textContent = "Loading product activity…";
 const { data, error } = await db.from("product_clicks")
  .select("product_name,event_type,created_at")
  .order("created_at", { ascending: false })
  .limit(100);
 if (error) {
  target.textContent = "Could not load product activity: " + error.message;
  return;
 }
 if (!data || !data.length) {
  target.textContent = "No product activity recorded yet.";
  return;
 }
 const counts = {};
 data.forEach(row => {
  const key = row.product_name;
  counts[key] ||= { views: 0, enquiries: 0 };
  if (row.event_type === "product_view") counts[key].views++;
  if (row.event_type === "whatsapp_enquiry") counts[key].enquiries++;
 });
 const summary = Object.entries(counts).map(([name, c]) =>
  `<div class="adminrow"><span><b>${esc(name)}</b><br><small>${c.views} product views · ${c.enquiries} WhatsApp button clicks</small></span></div>`
 ).join("");
 const recent = data.slice(0, 20).map(row =>
  `<div class="adminrow"><span><b>${esc(row.product_name)}</b><br><small>${row.event_type === "product_view" ? "Product viewed" : "WhatsApp enquiry button clicked"} · ${new Date(row.created_at).toLocaleString("en-IN")}</small></span></div>`
 ).join("");
 target.innerHTML = "<h3>Product summary (latest 100 events)</h3>" + summary +
  "<h3>Recent activity</h3>" + recent;
}

$("select-products").addEventListener("change",e=>{
 document.querySelectorAll(".select-product").forEach(box=>box.checked=e.target.checked);
});
$("apply-category").addEventListener("click",async()=>{
 const ids=[...document.querySelectorAll(".select-product:checked")].map(box=>box.value);
 const category=$("bulk-category").value.trim(), message=$("category-message");
 if(!ids.length||!category){message.textContent="Select products and enter a category first.";return;}
 const button=$("apply-category");button.disabled=true;
 try{
  let updated=0;
  for(let i=0;i<ids.length;i+=50){
   const {error}=await db.from("products").update({category}).in("id",ids.slice(i,i+50));
   if(error){message.textContent="Updated "+updated+" products. Remaining updates failed: "+error.message;await loadProducts();return;}
   updated+=Math.min(50,ids.length-i);
  }
  message.textContent="Category updated for "+ids.length+" products.";
  await loadProducts();
 }catch(error){message.textContent="Could not update categories: "+error.message;}
 finally{button.disabled=false;}
});

function clearDescriptionHelper() {
 ["desc-size","desc-material","desc-usage"].forEach(id=>$(id).value="");
 $("draft-message").textContent="";
}
$("draft-description").addEventListener("click",()=>{
 const name=$("name").value.trim(), brand=$("brand").value.trim(), category=$("category").value.trim();
 const message=$("draft-message"), description=$("description");
 if(!name){message.textContent="Enter a product name first.";return;}
 if(description.value.trim()&&!confirm("Replace the current description with a new draft?"))return;
 const size=$("desc-size").value.trim(), material=$("desc-material").value.trim(), usage=$("desc-usage").value.trim();
 const intro=name+(brand?" by "+brand:"")+(category?" is part of our "+category+" range.":" is listed in our Abbas Hardware catalogue.");
 const specs=[size?"Size: "+size+".":"",material?"Material: "+material+".":"",usage?"Suitable for: "+usage+".":""].filter(Boolean);
 description.value=[intro,...specs].join(" ").slice(0,3000);
 message.textContent="Draft ready. Review and edit it before saving the product.";
});


// Bulk import catalogue ZIP (CSV + product images). Existing products are never overwritten.
function parseImportCSV(input) {
 const rows=[]; let row=[], field="", quoted=false;
 for(let i=0;i<input.length;i++){
  const ch=input[i], next=input[i+1];
  if(quoted){
   if(ch==='"'&&next==='"'){field+='"';i++;}
   else if(ch==='"') quoted=false;
   else field+=ch;
  }else if(ch==='"') quoted=true;
  else if(ch===","){row.push(field);field="";}
  else if(ch==="\\n"||ch==="\\r"){
   if(ch==="\\r"&&next==="\\n")i++;
   row.push(field);field="";
   if(row.some(v=>v.trim()))rows.push(row);
   row=[];
  }else field+=ch;
 }
 row.push(field); if(row.some(v=>v.trim()))rows.push(row);
 if(!rows.length)return [];
 const headers=rows.shift().map(v=>v.trim().toLowerCase().replace(/^\\uFEFF/,""));
 return rows.map(values=>Object.fromEntries(headers.map((key,index)=>[key,(values[index]||"").trim()])));
}
function importColumn(row,names) {
 for(const name of names) if(row[name]!==undefined)return row[name];
 return "";
}
function normalizeZipPath(value){return String(value||"").split("\\").join("/").split("/").filter(part=>part&&part!==".").join("/").toLowerCase();}
function findZipImage(zip,imageName){
 const wanted=normalizeZipPath(imageName);
 const entries=Object.values(zip.files).filter(entry=>!entry.dir);
 const exact=entries.filter(entry=>normalizeZipPath(entry.name)===wanted);
 if(exact.length===1)return exact[0];
 if(exact.length>1)throw new Error("Duplicate exact image path: "+imageName);
 const base=wanted.split("/").pop();
 const matches=entries.filter(entry=>normalizeZipPath(entry.name).split("/").pop()===base);
 if(matches.length===1)return matches[0];
 if(matches.length>1)throw new Error("Image filename is ambiguous in ZIP (more than one folder has "+base+"). Put the exact folder path in image_filename.");
 return null;
}
$("bulk-import-btn").addEventListener("click",async()=>{
 const input=$("bulk-zip"),status=$("bulk-import-status"),button=$("bulk-import-btn");
 const file=input.files&&input.files[0];
 if(!file){status.textContent="Please select the product ZIP file first.";return;}
 if(!window.JSZip){status.textContent="ZIP reader could not load. Refresh and try again.";return;}
 button.disabled=true;let added=0,skipped=0,failed=0;
 try{
  const {data:sessionData,error:sessionError}=await db.auth.getSession();
  if(sessionError||!sessionData.session)throw new Error("Admin session expired. Please log in again.");
  status.textContent="Checking ZIP and product-to-image matches…";
  const zip=await JSZip.loadAsync(file);
  const csvEntry=Object.values(zip.files).find(entry=>!entry.dir&&entry.name.split("/").pop().toLowerCase()==="product_import.csv");
  if(!csvEntry)throw new Error("product_import.csv was not found inside the ZIP.");
  const rows=parseImportCSV(await csvEntry.async("string"));
  if(!rows.length)throw new Error("The product CSV is empty.");
  const {data:existing,error:existingError}=await db.from("products").select("name,brand");
  if(existingError)throw existingError;
  const known=new Set((existing||[]).map(p=>String(p.name||"").trim().toLowerCase()+"|"+String(p.brand||"").trim().toLowerCase()));
  const prepared=[],issues=[],seen=new Set();
  for(let i=0;i<rows.length;i++){
   const row=rows[i],name=importColumn(row,["name","product_name","title"]),brand=importColumn(row,["brand"])||"HABLO";
   const imageName=importColumn(row,["image_filename","image","filename","photo"]);
   if(!name||!imageName){issues.push("CSV row "+(i+2)+": product name or image_filename is missing.");continue;}
   const key=name.toLowerCase()+"|"+brand.toLowerCase();
   if(seen.has(key)){issues.push("CSV row "+(i+2)+": duplicate product name/brand — "+name);continue;}
   seen.add(key);
   let imageEntry;
   try{imageEntry=findZipImage(zip,imageName);}catch(e){issues.push("CSV row "+(i+2)+" ("+name+"): "+e.message);continue;}
   if(!imageEntry){issues.push("CSV row "+(i+2)+" ("+name+"): image not found — "+imageName);continue;}
   if(known.has(key)){skipped++;continue;}
   prepared.push({row,name,brand,imageName,imageEntry});
  }
  if(issues.length)throw new Error("ZIP validation failed. No products were imported. Fix these CSV/image mapping issues:\\n"+issues.slice(0,12).join("\\n")+(issues.length>12?"\\n…and "+(issues.length-12)+" more.":""));
  const sample=prepared.slice(0,8).map(p=>"• "+p.name+"  ←  "+p.imageName).join("\\n");
  const confirmText="ZIP mapping checked: "+prepared.length+" new products ready; "+skipped+" existing products will be skipped.\\n\\n"+(sample||"No new products to add.")+"\\n\\nContinue? Existing products and their manually changed photos will NOT be modified.";
  if(!confirm(confirmText)){status.textContent="Import cancelled. No products were changed.";return;}
  for(let i=0;i<prepared.length;i++){
   const {row,name,brand,imageName,imageEntry}=prepared[i];
   try{
    status.textContent="Uploading "+(i+1)+"/"+prepared.length+" · "+name;
    const originalBlob=await imageEntry.async("blob");
    const sourceFile=new File([originalBlob],imageName,{type:originalBlob.type||"image/jpeg"});
    const imageBlob=await prepareUploadImage(sourceFile);
    const filePath="catalogue-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".jpg";
    const upload=await db.storage.from("product-images").upload(filePath,imageBlob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
    if(upload.error)throw upload.error;
    const {data:publicData}=db.storage.from("product-images").getPublicUrl(filePath);
    const priceValue=Number(importColumn(row,["price"])||0),discountValue=Number(importColumn(row,["discount_percent","discount"])||0);
    const inserted=await db.from("products").insert({name,brand,category:importColumn(row,["category"])||"Hardware",description:importColumn(row,["description"]),price:Number.isFinite(priceValue)?priceValue:0,discount_percent:Number.isFinite(discountValue)?discountValue:0,photo_url:publicData.publicUrl,stock_status:importColumn(row,["stock_status"])||"in_stock"});
    if(inserted.error){await db.storage.from("product-images").remove([filePath]);throw inserted.error;}
    added++;
   }catch(itemError){failed++;status.textContent="Failed "+name+": "+(itemError.message||"Unknown error");}
  }
  await loadProducts();
  status.textContent="ZIP import finished. Added: "+added+" · Existing products safely skipped: "+skipped+" · Failed: "+failed+". Existing product photos were not changed.";
 }catch(error){status.textContent="Import stopped: "+(error.message||"Unknown error");}
 finally{button.disabled=false;}
});

// Direct PDF catalogue import: supports up to 100 pages/products.
const pdfKnownProductNames = {
 1:"Aluminium Organized Inner Drawer",
 2:"Seasoning Pull-Out",
 3:"OZONE Special Hinges – Product Price List",
 4:"Wall Shelf Rod",
 5:"Short Arm Hinge",
 6:"Bi-Fold Lift-Up",
 7:"Round Waste Bin (PVC)",
 8:"Ozoline Plus Sliding System",
 9:"Bed Lift-Up System",
 10:"Space Saving Table Brackets",
 11:"Rolling Shutter",
 12:"Universal Bottle Pull Out & Kitchen Tall Unit"
};
function pdfPageProductDetails(textContent,pageNo){
 const lines=textContent.items.map(item=>String(item.str||"").trim()).filter(Boolean);
 const clean=lines.filter(line=>!/^(HABLO|www\\.|page \\d+|catalogue)$/i.test(line));
 const name=pdfKnownProductNames[pageNo] || (clean.find(line=>line.length>=4&&line.length<=90&&!/^\\d+[.)]?$/.test(line)) || ("HABLO Catalogue Product - Page "+pageNo));
 const description=(clean.join(" ").replace(/\\s+/g," ").slice(0,2500) || name+" by HABLO. Refer to catalogue page "+pageNo+" for product specifications and finish.");
 return {name,description};
}
$("bulk-pdf-import-btn").addEventListener("click", async () => {
 const input=$("bulk-pdf"),status=$("bulk-pdf-import-status"),button=$("bulk-pdf-import-btn");
 const file=input.files&&input.files[0];
 if(!file){status.textContent="Please select the catalogue PDF first.";return;}
 if(!window.pdfjsLib){status.textContent="PDF reader could not load. Refresh the page and try again.";return;}
 button.disabled=true;let added=0,skipped=0,failed=0;
 try{
  const {data:sessionData,error:sessionError}=await db.auth.getSession();
  if(sessionError||!sessionData.session)throw new Error("Admin session expired. Please log in again.");
  status.textContent="Opening PDF catalogue…";
  pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  if(pdf.numPages>100)throw new Error("This PDF has "+pdf.numPages+" pages. Maximum supported is 100 pages per import. Split it into files of 100 pages or less.");
  const {data:existing,error:existingError}=await db.from("products").select("name,brand");
  if(existingError)throw existingError;
  const known=new Set((existing||[]).map(p=>String(p.name||"").trim().toLowerCase()+"|"+String(p.brand||"").trim().toLowerCase()));
  // Use the same brand names already represented in the home-page brand list.
  const availableBrands=[...new Set((existing||[]).map(p=>String(p.brand||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(!availableBrands.length)throw new Error("Home page brand list is empty. Add at least one brand before importing a PDF.");
  let fallbackBrand="";
  for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
   let filePath=null;
   try{
    status.textContent="Reading page "+pageNo+"/"+pdf.numPages+"…";
    const page=await pdf.getPage(pageNo);
    const pageText=await page.getTextContent();
    const details=pdfPageProductDetails(pageText,pageNo);
    const searchableText=pageText.items.map(item=>String(item.str||"")).join(" ").toLowerCase();
    const matches=availableBrands.filter(candidate=>searchableText.includes(candidate.toLowerCase()));
    let brand=matches.length===1?matches[0]:"";
    if(matches.length>1){
     const choices=matches.map((value,index)=>(index+1)+". "+value).join("\\n");
     const answer=prompt("Page "+pageNo+" ("+details.name+") has multiple known brands. Enter the matching number:\\n"+choices);
     const selected=Number(answer);
     if(Number.isInteger(selected)&&selected>=1&&selected<=matches.length)brand=matches[selected-1];
    }
    if(!brand){
     if(!fallbackBrand){
      const choices=availableBrands.map((value,index)=>(index+1)+". "+value).join("\\n");
      const answer=prompt("This PDF page's brand could not be read from its text (logos/images may not be readable). Choose the fallback brand for pages without a detected brand:\\n"+choices+"\\n\\nEnter the brand number, or Cancel to stop importing.");
      if(answer===null)throw new Error("Import cancelled: brand was not confirmed.");
      const selected=Number(answer);
      if(!Number.isInteger(selected)||selected<1||selected>availableBrands.length)throw new Error("Invalid brand selection. Import stopped without guessing.");
      fallbackBrand=availableBrands[selected-1];
     }
     brand=fallbackBrand;
    }
    const key=details.name.toLowerCase()+"|"+brand.toLowerCase();
    if(known.has(key)){skipped++;status.textContent="Page "+pageNo+"/"+pdf.numPages+" · duplicate skipped: "+name;continue;}
    const viewport=page.getViewport({scale:1.45});
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.82));
    canvas.width=0;canvas.height=0;
    if(!blob)throw new Error("Could not render page "+pageNo);
    const imageBlob=await prepareUploadImage(new File([blob],"hablo-page-"+pageNo+".jpg",{type:"image/jpeg"}));
    filePath="catalogue-pdf-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".jpg";
    const upload=await db.storage.from("product-images").upload(filePath,imageBlob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
    if(upload.error)throw upload.error;
    const {data:publicData}=db.storage.from("product-images").getPublicUrl(filePath);
    const inserted=await db.from("products").insert({name,brand,category:"Hardware",description:details.description,price:0,discount_percent:0,photo_url:publicData.publicUrl,stock_status:"in_stock"});
    if(inserted.error){await db.storage.from("product-images").remove([filePath]);throw inserted.error;}
    known.add(key);added++;
   }catch(itemError){failed++;status.textContent="Page "+pageNo+" failed: "+(itemError.message||"Unknown error");}
   status.textContent="Importing PDF "+pageNo+"/"+pdf.numPages+" · Added "+added+", duplicates skipped "+skipped+", failed "+failed;
  }
  await loadProducts();
  status.textContent="PDF import finished. Added: "+added+" · Duplicates skipped: "+skipped+" · Failed: "+failed+". Maximum supported: 100 pages/products.";
 }catch(error){status.textContent="PDF import stopped: "+(error.message||"Unknown error");}
 finally{button.disabled=false;}
});
