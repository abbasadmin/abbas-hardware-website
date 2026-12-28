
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
  await Promise.allSettled([loadProducts(), loadProductInterest(), loadPartyCatalogues()]);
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

let aiDescriptionSequence = 0;
let aiDescriptionTimer = null;
let lastAiDescription = "";

const aiStatus = document.createElement("p");
aiStatus.id = "ai-description-status";
aiStatus.setAttribute("role", "status");
aiStatus.setAttribute("aria-live", "polite");
aiStatus.style.margin = "8px 0";
aiStatus.style.fontSize = "13px";
aiStatus.style.color = "#64748b";

const aiButton = document.createElement("button");
aiButton.type = "button";
aiButton.className = "secondary";
aiButton.textContent = "Regenerate AI description";
aiButton.style.margin = "4px 0 12px";
aiButton.addEventListener("click", () => generateAiDescription());

preview.insertAdjacentElement("afterend", aiStatus);
aiStatus.insertAdjacentElement("afterend", aiButton);

picker.addEventListener("change", () => {
 selectedImage = picker.files[0] || null;
 aiDescriptionSequence++;
 lastAiDescription = "";
 if (selectedImage) {
  if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);
  preview.src = URL.createObjectURL(selectedImage);
  preview.style.display = "block";
  void generateAiDescription();
 } else {
  preview.style.display = "none";
  aiStatus.textContent = "";
 }
});

async function generateAiDescription() {
 if (!selectedImage || !db) return;
 const sequence = ++aiDescriptionSequence;
 aiButton.disabled = true;
 aiStatus.textContent = "AI is checking the product image and writing a description…";
 try {
  const { data, error } = await db.auth.getSession();
  const accessToken = data && data.session && data.session.access_token;
  if (error || !accessToken) throw new Error("Please sign in again to generate a description.");

  const imageBlob = await prepareUploadImage(selectedImage);
  const imageDataUrl = await new Promise((resolve, reject) => {
   const reader = new FileReader();
   reader.onload = () => resolve(String(reader.result || ""));
   reader.onerror = () => reject(new Error("Could not read the selected product image."));
   reader.readAsDataURL(imageBlob);
  });

  const response = await fetch("/api/describe-product", {
   method: "POST",
   headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
   body: JSON.stringify({
    imageDataUrl,
    name: $("name").value.trim(),
    brand: $("brand").value.trim(),
    category: $("category").value.trim()
   })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Could not generate the description.");
  if (sequence !== aiDescriptionSequence) return;

  const description = String(result.description || "").trim();
  if (!description) throw new Error("AI did not return a description. Please try again.");
  $("description").value = description;
  lastAiDescription = description;
  aiStatus.textContent = "AI description ready. Review it and edit anything before saving.";
 } catch (error) {
  if (sequence === aiDescriptionSequence) aiStatus.textContent = error.message || "AI description failed. You can enter a description manually.";
 } finally {
  if (sequence === aiDescriptionSequence) aiButton.disabled = false;
 }
}

["name", "brand", "category"].forEach(id => {
 $(id).addEventListener("input", () => {
  if (!selectedImage) return;
  const currentDescription = $("description").value.trim();
  if (currentDescription && currentDescription !== lastAiDescription) return;
  clearTimeout(aiDescriptionTimer);
  aiDescriptionTimer = setTimeout(() => void generateAiDescription(), 900);
 });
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
 aiDescriptionSequence++;
 lastAiDescription = "";
 aiStatus.textContent = "";
 aiButton.disabled = false;
 selectedImage = null;
 if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);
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

function suggestProductDescription(name) {
 const key=String(name||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const descriptions=[
  [/sofa leg 4a|sofa leg/, "Durable black sofa leg designed to provide stable support for upholstered furniture. Available in 130 mm and 150 mm heights, with a stated load capacity of up to 500 kg per piece."],
  [/pole shelving system|pole shelving/, "Aluminium section for a pole shelving system with an in-built Luminor 15 lighting channel. Designed to combine open storage with integrated LED illumination. A 5 mm LED strip is recommended and is purchased separately."],
  [/e fix housing 18|e fix housing/, "Strong, cost-effective fitting housing for 18 mm thick boards. Designed for high torsional rigidity and resistance to cracking. Available in White, Black and Beige finishes."],
  [/sensor adaptor cord|sensor adapter cord/, "Adaptor cord for connecting sensors to Series 2 and Series 3 power supplies, enabling centralised control of connected lights. Supplied in a black finish."],
  [/pro motion drawer system|pro motion.*drawer|drawer system s3/, "Pro-Motion S3 drawer system in an oak finish, designed for organised kitchen storage. The shown configuration includes drawer heights of 90 mm, 122 mm and 172 mm."],
  [/table bracket recessed|recessed table bracket/, "Recessed table bracket designed for fold-away tables. Features a release latch for folding and is suitable for tabletops at least 25 mm thick. Available in Anthracite and White Matt finishes. Tabletop is not included."],
  [/6 module electric box|electric box.*edge mount|edge mount electric box/, "Edge-mount 6-module electric box for desks and workstations. Includes two universal 6A power sockets, one USB-C charger and one USB-A charger. Supplied with a 2-metre power cord and plug."],
  [/heavy duty cabinet support|cabinet support/, "Heavy-duty support bracket designed to secure floating cabinets and provide reliable strength. Rated for a maximum load of 200 kg per set and supplied in a black finish."],
  [/aluminium profile|aluminium section/, "Aluminium profile section for furniture and interior fitting applications. Please contact Abbas Hardware to confirm the required profile size, finish and compatibility."]
 ];
 const match=descriptions.find(([pattern])=>pattern.test(key));
 return match?match[1]:"";
}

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
 const suggested=suggestProductDescription(name);
 const intro=suggested || (name+(brand?" by "+brand:"")+(category?" is part of our "+category+" range.":" is listed in our Abbas Hardware catalogue."));
 const specs=[size?"Size: "+size+".":"",material?"Material: "+material+".":"",usage?"Suitable for: "+usage+".":""].filter(Boolean);
 description.value=[intro,...specs].join(" ").slice(0,3000);
 message.textContent="Product description drafted. Review the details and edit before saving.";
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
 button.disabled=true;
 let overlay=null;
 try{
  const {data:sessionData,error:sessionError}=await db.auth.getSession();
  if(sessionError||!sessionData.session)throw new Error("Admin session expired. Please log in again.");
  status.textContent="Reading product images from ZIP…";
  const zip=await JSZip.loadAsync(file);
  const imageEntries=Object.values(zip.files).filter(entry=>!entry.dir&&/\.(jpe?g|png|webp|gif)$/i.test(entry.name));
  if(!imageEntries.length)throw new Error("No JPG, PNG, WEBP or GIF product images found inside this ZIP.");
  const {data:existing,error:existingError}=await db.from("products").select("name,brand");
  if(existingError)throw existingError;
  const existingKeys=new Set((existing||[]).map(p=>String(p.name||"").trim().toLowerCase()+"|"+String(p.brand||"").trim().toLowerCase()));
  const currentBrands=[...new Set((existing||[]).map(p=>String(p.brand||"").trim()).filter(Boolean))].sort();
  // Do not use prompt(): it is blocked in the embedded browser. Brands are editable in the preview cards.
  const defaultBrand=currentBrands[0]||"";
  const records=[];
  for(const entry of imageEntries){
   const blob=await entry.async("blob");
   const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
   const base=entry.name.split("/").pop().replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").replace(/\s+/g," ").trim();
   let extractedDescription="";
   if(window.Tesseract){
    try{
     status.textContent="Reading image text "+(records.length+1)+"/"+imageEntries.length+"…";
     const ocr=await Tesseract.recognize(dataUrl,"eng");
     extractedDescription=String(ocr.data&&ocr.data.text||"").replace(/\\s+/g," ").trim().slice(0,3000);
    }catch(ocrError){console.warn("Image text extraction failed:",ocrError);}
   }
   records.push({entry,blob,preview:dataUrl,name:"",brand:defaultBrand,description:suggestProductDescription(base),removed:false,filename:entry.name.split("/").pop(),suggestion:base});
  }
  overlay=document.createElement("div");
  overlay.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.72);overflow:auto;padding:24px;display:flex;justify-content:center;align-items:flex-start";
  const panel=document.createElement("div");
  panel.style.cssText="background:#fff;color:#222;border-radius:12px;padding:20px;width:min(1100px,100%);margin:auto";
  const heading=document.createElement("h2");heading.textContent="Preview products — add product titles";panel.appendChild(heading);
  const info=document.createElement("p");info.textContent="Each image is shown below. Enter the correct Product Name and Brand before importing. Nothing is saved until you click Import Products.";panel.appendChild(info);
  const grid=document.createElement("div");grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px;max-height:65vh;overflow:auto;padding:4px";
  records.forEach((record,index)=>{
   const card=document.createElement("div");card.style.cssText="border:1px solid #ddd;border-radius:9px;padding:10px;min-width:0";
   const img=document.createElement("img");img.src=record.preview;img.alt=record.filename;img.style.cssText="width:100%;height:160px;object-fit:contain;background:#f6f6f6;border-radius:6px";
   const filename=document.createElement("div");filename.textContent=record.filename;filename.style.cssText="font-size:12px;color:#666;margin:6px 0;overflow-wrap:anywhere";
   const nameLabel=document.createElement("label");nameLabel.textContent="Product title";nameLabel.style.cssText="display:block;font-size:13px;margin:8px 0 3px";
   const nameInput=document.createElement("input");nameInput.type="text";nameInput.placeholder="Enter product name";nameInput.value=record.suggestion;nameInput.style.cssText="width:100%;box-sizing:border-box;padding:9px;border:1px solid #bbb;border-radius:5px";
   nameInput.addEventListener("input",()=>{record.name=nameInput.value.trim();const suggested=suggestProductDescription(record.name);if(suggested&&!record.descriptionEdited){record.description=suggested;descInput.value=suggested;}});record.name=record.suggestion;
   const brandLabel=document.createElement("label");brandLabel.textContent="Brand";brandLabel.style.cssText="display:block;font-size:13px;margin:8px 0 3px";
   const brandInput=document.createElement("input");brandInput.type="text";brandInput.placeholder="Enter brand name";brandInput.value=record.brand;brandInput.style.cssText="width:100%;box-sizing:border-box;padding:9px;border:1px solid #bbb;border-radius:5px";
   brandInput.addEventListener("input",()=>record.brand=brandInput.value.trim());
   const descLabel=document.createElement("label");descLabel.textContent="Product description";descLabel.style.cssText="display:block;font-size:13px;margin:8px 0 3px";
   const descInput=document.createElement("textarea");descInput.rows=4;descInput.maxLength=3000;descInput.placeholder="A product-specific description will appear here when available. Review and edit before importing.";descInput.value=record.description;descInput.style.cssText="width:100%;box-sizing:border-box;padding:9px;border:1px solid #bbb;border-radius:5px;resize:vertical";
   descInput.addEventListener("input",()=>{record.description=descInput.value.trim();record.descriptionEdited=true;});
   const removeLabel=document.createElement("label");removeLabel.style.cssText="display:flex;align-items:center;gap:7px;margin-top:10px;font-size:13px";
   const removeInput=document.createElement("input");removeInput.type="checkbox";removeInput.style.width="auto";removeInput.checked=false;
   removeInput.addEventListener("change",()=>{record.removed=removeInput.checked;card.style.opacity=record.removed?".45":"1";img.style.filter=record.removed?"grayscale(1)":"";});
   removeLabel.append(removeInput,document.createTextNode("Remove this image from import"));
   card.append(img,filename,nameLabel,nameInput,brandLabel,brandInput,descLabel,descInput,removeLabel);grid.appendChild(card);
  });
  panel.appendChild(grid);
  const actions=document.createElement("div");actions.style.cssText="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap";
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Cancel";cancel.style.cssText="padding:10px 18px;border:1px solid #999;border-radius:6px;background:#fff;color:#222";
  const submit=document.createElement("button");submit.type="button";submit.textContent="Import Products";submit.style.cssText="padding:10px 18px;border:0;border-radius:6px;background:#1769aa;color:#fff";
  actions.append(cancel,submit);panel.appendChild(actions);overlay.appendChild(panel);document.body.appendChild(overlay);
  const closePreview=()=>{if(overlay&&overlay.parentNode)overlay.parentNode.removeChild(overlay);};
  cancel.addEventListener("click",()=>{closePreview();status.textContent="Import cancelled. No products were changed.";});
  submit.addEventListener("click",async()=>{
   const activeRecords=records.filter(r=>!r.removed);
   if(!activeRecords.length){alert("All images are marked for removal. Keep at least one image to import.");return;}
   const missing=activeRecords.filter(r=>!r.name||!r.brand);
   if(missing.length){alert("Please enter Product Name and Brand for every image kept for import.");return;}
   const seen=new Set();for(const r of activeRecords){const key=r.name.toLowerCase()+"|"+r.brand.toLowerCase();if(seen.has(key)){alert("Duplicate product title and brand: "+r.name);return;}seen.add(key);}
   submit.disabled=true;cancel.disabled=true;
   let added=0,skipped=0,failed=0;
   const removed=records.length-activeRecords.length;
   closePreview();
   for(let i=0;i<activeRecords.length;i++){
    const r=activeRecords[i],key=r.name.toLowerCase()+"|"+r.brand.toLowerCase();
    if(existingKeys.has(key)){skipped++;continue;}
    let filePath=null;
    try{
     status.textContent="Uploading "+(i+1)+"/"+activeRecords.length+" · "+r.name;
     const sourceFile=new File([r.blob],r.filename,{type:r.blob.type||"image/jpeg"});
     const imageBlob=await prepareUploadImage(sourceFile);
     filePath="catalogue-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".jpg";
     const upload=await db.storage.from("product-images").upload(filePath,imageBlob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
     if(upload.error)throw upload.error;
     const {data:publicData}=db.storage.from("product-images").getPublicUrl(filePath);
     const inserted=await db.from("products").insert({name:r.name,brand:r.brand,category:"Hardware",description:r.description||"",price:0,discount_percent:0,photo_url:publicData.publicUrl,stock_status:"in_stock"});
     if(inserted.error){await db.storage.from("product-images").remove([filePath]);throw inserted.error;}
     existingKeys.add(key);added++;
    }catch(e){failed++;status.textContent="Failed "+r.name+": "+(e.message||"Unknown error");}
   }
   await loadProducts();
   status.textContent="ZIP import finished. Added: "+added+" · Existing products skipped: "+skipped+" · Images removed: "+removed+" · Failed: "+failed+".";
  });
 }catch(error){if(overlay&&overlay.parentNode)overlay.parentNode.removeChild(overlay);status.textContent="Import stopped: "+(error.message||"Unknown error");}
 finally{button.disabled=false;}
});

// Direct PDF catalogue import: supports up to 100 pages/products.
function pdfPageProductDetails(textContent,pageNo){
 const lines=textContent.items.map(item=>String(item.str||"").replace(/\s+/g," ").trim()).filter(Boolean);
 const clean=lines.filter(line=>
  !/^www\.|^https?:|^page \d+|^catalogue$/i.test(line) &&
  !/^(?:code|sku|item code|mrp|price|rs\.?|₹)\s*[:#-]?/i.test(line) &&
  !/^[A-Z0-9-]{3,18}$/.test(line) &&
  !/^\d+(?:[.,]\d+)?(?:mm|cm|kg|pcs|pc|set|ltr|litre)?$/i.test(line)
 );
 const name=clean.find(line=>line.length>=4&&line.length<=90&&!/^\d+[.)]?$/.test(line)) || ("Catalogue Product - Page "+pageNo);
 const suggested=suggestProductDescription(name);
 const useful=clean.filter(line=>line!==name&&line.length>=24&&/[a-z]{3,}/i.test(line)&&!/^available now$/i.test(line));
 const description=suggested || (useful.length
  ? name+". "+useful.slice(0,5).join(" ").replace(/\s+/g," ").slice(0,1200)
  : "Please contact Abbas Hardware for product specifications, available sizes and finishes.");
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
  // Seed suggestions from brands already used by products; new brand names can also be typed during import.
  const availableBrands=[...new Set((existing||[]).map(p=>String(p.brand||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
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
     const answer=prompt("Page "+pageNo+" ("+details.name+") contains multiple existing brands. Enter the matching number:\\n"+choices);
     if(answer===null)throw new Error("Import cancelled by user.");
     const selected=Number(answer);
     if(Number.isInteger(selected)&&selected>=1&&selected<=matches.length)brand=matches[selected-1];
     else throw new Error("Invalid brand selection. Import stopped.");
    }
    if(!brand){
     const choices=availableBrands.map((value,index)=>(index+1)+". "+value).join("\\n");
     const promptText="Brand not detected on PDF page "+pageNo+" ("+details.name+"). Enter an existing brand number OR type a new brand name (for example OZONE).\\n"+(choices?choices+"\\n":"No existing brand names yet.\\n")+"\\nCancel to stop importing.";
     const answer=prompt(promptText);
     if(answer===null)throw new Error("Import cancelled by user.");
     const selected=Number(answer);
     if(Number.isInteger(selected)&&selected>=1&&selected<=availableBrands.length)brand=availableBrands[selected-1];
     else if(answer.trim())brand=answer.trim();
     else throw new Error("Brand name is required. Import stopped.");
     if(!availableBrands.some(value=>value.toLowerCase()===brand.toLowerCase()))availableBrands.push(brand);
    }
    const key=details.name.toLowerCase()+"|"+brand.toLowerCase();
    if(known.has(key)){skipped++;status.textContent="Page "+pageNo+"/"+pdf.numPages+" · duplicate skipped: "+details.name;continue;}
    const viewport=page.getViewport({scale:1.45});
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.82));
    canvas.width=0;canvas.height=0;
    if(!blob)throw new Error("Could not render page "+pageNo);
    const imageBlob=await prepareUploadImage(new File([blob],"catalogue-page-"+pageNo+".jpg",{type:"image/jpeg"}));
    filePath="catalogue-pdf-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".jpg";
    const upload=await db.storage.from("product-images").upload(filePath,imageBlob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
    if(upload.error)throw upload.error;
    const {data:publicData}=db.storage.from("product-images").getPublicUrl(filePath);
    const inserted=await db.from("products").insert({name:details.name,brand,category:"Hardware",description:details.description,price:0,discount_percent:0,photo_url:publicData.publicUrl,stock_status:"in_stock"});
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

// Company party catalogue collection: separate PDFs in the catalogues/parties folder.
const partyNameInput = document.getElementById("party-catalogue-name");
const partyDescriptionInput = document.getElementById("party-catalogue-description");
const partyDetectStatus = document.getElementById("party-catalogue-detect-status");
let partyPdfDetectionSequence = 0;

function detectPartyCompany(text, filename) {
 const haystack = (String(filename || "") + " " + String(text || "")).toUpperCase();
 const known = ["FABER","FRANKE","HAFELE","OZONE","DORMA","EBCO","GODREJ","HETTICH","BLUM","YALE","EUROPA","KICH"];
 const match = known.find(name => new RegExp("\\b" + name + "\\b", "i").test(haystack));
 if (match) return match;
 const base = String(filename || "").replace(/\.pdf$/i,"").replace(/^\d+-/,"").replace(/[_-]+/g," ").trim();
 return base ? base.replace(/\b\w/g, c => c.toUpperCase()).slice(0,100) : "";
}

function makePartyDescription(text) {
 const lines = String(text || "").split(/[\r\n]+/).map(s => s.replace(/\s+/g," ").trim())
  .filter(s => s.length >= 18 && s.length <= 220)
  .filter(s => !/^(page\s+\d+|www\.|https?:|copyright|all rights reserved|contents)$/i.test(s))
  .filter(s => !/^\d+[\s./-]*$/.test(s));
 const unique = [...new Set(lines)];
 return unique.slice(0,7).join(" ").slice(0,1100);
}

async function detectPartyPdfDetails(file) {
 const sequence = ++partyPdfDetectionSequence;
 if (!file || !window.pdfjsLib) return;
 partyDetectStatus.textContent = "PDF-ல் இருந்து Company Name மற்றும் Description படிக்கிறது…";
 try {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  let collected = "";
  const pagesToRead = Math.min(pdf.numPages, 5);
  for (let pageNo=1; pageNo<=pagesToRead; pageNo++) {
   const page = await pdf.getPage(pageNo);
   const content = await page.getTextContent();
   collected += "\n" + content.items.map(item=>String(item.str||"")).join("\n");
  }
  if (sequence !== partyPdfDetectionSequence) return;
  if (collected.trim().length < 30 && window.Tesseract && pdf.numPages) {
   partyDetectStatus.textContent = "PDF scan image-ஆக உள்ளது. OCR மூலம் படிக்கிறது…";
   const page = await pdf.getPage(1);
   const viewport = page.getViewport({scale:1.35});
   const canvas = document.createElement("canvas");
   canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
   await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
   const ocr = await Tesseract.recognize(canvas, "eng");
   collected += "\n" + String(ocr.data && ocr.data.text || "");
   canvas.width = 0; canvas.height = 0;
  }
  if (sequence !== partyPdfDetectionSequence) return;
  const company = detectPartyCompany(collected, file.name);
  const description = makePartyDescription(collected);
  if (company) partyNameInput.value = company;
  if (description) partyDescriptionInput.value = description;
  partyDetectStatus.textContent = (company ? "Company Name: "+company+". " : "Company name கண்டறியப்படவில்லை. ") +
   (description ? "Description PDF-ல் இருந்து நிரப்பப்பட்டது. Save செய்வதற்கு முன் சரிபார்க்கவும்." :
    "PDF-ல் searchable text கிடைக்கவில்லை. Description-ஐ கைமுறையாக உள்ளிடவும்.");
 } catch (error) {
  if (sequence === partyPdfDetectionSequence) partyDetectStatus.textContent =
   "PDF auto-read செய்ய முடியவில்லை: "+(error.message||"Company name மற்றும் description-ஐ கைமுறையாக உள்ளிடவும்.");
 }
}



const partyFileInput = document.getElementById("party-catalogue-file");
const partyUploadButton = document.getElementById("upload-party-catalogue");
const partyStatus = document.getElementById("party-catalogue-status");
const partyList = document.getElementById("party-catalogue-list");

if (partyFileInput) partyFileInput.addEventListener("change", () => {
 const file = partyFileInput.files && partyFileInput.files[0];
 if (!file) return;
 if (!partyNameInput.value.trim() || /^FABER$/i.test(partyNameInput.value.trim())) partyNameInput.value = detectPartyCompany("", file.name);
 partyDescriptionInput.value = "";
 void detectPartyPdfDetails(file);
});
async function loadPartyCatalogues() {
 if (!db || !partyList) return;
 partyList.textContent = "Loading saved catalogues…";
 try {
  // Read the parent folder first, then the party folder. This also verifies
  // that the expected storage folder exists before reporting an empty list.
  const parent = await db.storage.from("product-images").list("catalogues", {
   limit: 500, sortBy: { column: "created_at", order: "desc" }
  });
  if (parent.error) throw parent.error;
  const folder = (parent.data || []).find(item => item.name === "parties" && item.id == null);
  const result = await db.storage.from("product-images").list("catalogues/parties", {
   limit: 500, sortBy: { column: "created_at", order: "desc" }
  });
  if (result.error) throw result.error;
  const files = (result.data || []).filter(item => item.name && item.name.toLowerCase().endsWith(".pdf"));
  partyList.replaceChildren();
  if (!files.length) {
   partyList.textContent = folder
    ? "Folder found, but no PDF files were returned. Please check Storage list permission for this bucket."
    : "No PDF files found in catalogues/parties. Please upload again and refresh.";
   return;
  }
  files.forEach(file => {
   const path = "catalogues/parties/" + file.name;
   const row = document.createElement("div");
   row.className = "adminrow";
   row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap";
   const label = document.createElement("strong");
   label.textContent = file.name.replace(/^\d+-/, "").replace(/\.pdf$/i, "").replace(/-/g, " ");
   const actions = document.createElement("div");
   actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
   const { data: urlData } = db.storage.from("product-images").getPublicUrl(path);
   const view = document.createElement("a");
   view.href = urlData.publicUrl; view.target = "_blank"; view.rel = "noopener"; view.textContent = "View";
   const download = document.createElement("a");
   download.href = urlData.publicUrl + (urlData.publicUrl.includes("?") ? "&" : "?") + "download";
   download.textContent = "Download"; download.setAttribute("download", "");
   const remove = document.createElement("button");
   remove.type = "button"; remove.className = "secondary"; remove.textContent = "Delete";
   remove.addEventListener("click", async () => {
    if (!confirm("Delete this catalogue PDF? This cannot be undone.")) return;
    remove.disabled = true;
    const deleted = await db.storage.from("product-images").remove([path, path.replace(/\.pdf$/i, ".json")]);
    if (deleted.error) {
     partyStatus.textContent = "Delete failed: " + deleted.error.message;
     remove.disabled = false;
     return;
    }
    partyStatus.textContent = "Catalogue deleted.";
    await loadPartyCatalogues();
   });
   actions.append(view, download, remove);
   row.append(label, actions);
   partyList.appendChild(row);
  });
 } catch (error) {
  partyList.textContent = "Could not load catalogues: " + (error.message || "Please try again.");
 }
}

if (partyUploadButton) {
 partyUploadButton.addEventListener("click", async () => {
  const file = partyFileInput.files && partyFileInput.files[0];
  const name = (partyNameInput.value || "").trim();
  const description = (partyDescriptionInput && partyDescriptionInput.value || "").trim();
  if (!name) { partyStatus.textContent = "Enter the company / party name."; return; }
  if (!file) { partyStatus.textContent = "Select a PDF file first."; return; }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
   partyStatus.textContent = "Only PDF files are supported."; return;
  }
  if (file.size > 50 * 1024 * 1024) {
   partyStatus.textContent = "PDF is over 50 MB. Compress it and try again."; return;
  }
  partyUploadButton.disabled = true;
  partyStatus.textContent = "Uploading catalogue…";
  try {
   const { data: sessionData, error: sessionError } = await db.auth.getSession();
   if (sessionError || !sessionData || !sessionData.session) throw new Error("Admin session expired. Please sign in again.");
   const safeName = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
   const uniqueId = (window.crypto && typeof window.crypto.randomUUID === "function")
    ? window.crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
   const path = "catalogues/parties/" + Date.now() + "-" + uniqueId + "-" + safeName + ".pdf";
   const { error } = await db.storage.from("product-images").upload(path, file, {
    contentType: "application/pdf", cacheControl: "3600", upsert: false
   });
   if (error) throw error;
   // Store the extracted company name and description beside the PDF as a small JSON sidecar.
   const metadataPath = path.replace(/\.pdf$/i, ".json");
   const metadataBlob = new Blob([JSON.stringify({companyName:name, description, sourceFile:file.name, updatedAt:new Date().toISOString()})], {type:"application/json"});
   const metadataUpload = await db.storage.from("product-images").upload(metadataPath, metadataBlob, {
    contentType:"application/json", cacheControl:"3600", upsert:false
   });
   if (metadataUpload.error) {
    await db.storage.from("product-images").remove([path]);
    throw metadataUpload.error;
   }
   partyStatus.textContent = "Saved successfully.";
   partyNameInput.value = "";
   if (partyDescriptionInput) partyDescriptionInput.value = "";
   if (partyDetectStatus) partyDetectStatus.textContent = "PDF select செய்ததும் Company Name மற்றும் Description தானாக நிரப்பப்படும்.";
   partyFileInput.value = "";
   await loadPartyCatalogues();
  } catch (error) {
   partyStatus.textContent = "Upload failed: " + (error.message || "Please try again.");
  } finally {
   partyUploadButton.disabled = false;
  }
 });
}
