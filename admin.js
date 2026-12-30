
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
  await Promise.allSettled([loadProducts(), loadProductInterest(), loadPartyCatalogues(), loadAdVideos(), loadWebsiteVisits()]);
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

// Single and multiple product photo upload modes.
const multiPhotoInput = $("multiple-product-photos");
const multiPhotoCards = $("multiple-photo-cards");
const multiPhotoPanel = $("multiple-photo-panel");
const multiPhotoStatus = $("multiple-photo-status");
const multiSaveButton = $("save-multiple-products");
const uploadModeBox = document.querySelector(".product-upload-mode");
const singleModeButton = $("single-photo-mode");
const multipleModeButton = $("multiple-photo-mode");

function setProductPhotoMode(mode) {
 const multi = mode === "multiple";
 [...$("product-form").children].forEach(child => {
  if (child !== uploadModeBox) child.hidden = multi;
 });
 multiPhotoPanel.hidden = !multi;
 singleModeButton.disabled = !multi;
 multipleModeButton.disabled = multi;
 if (!multi) {
  multiPhotoInput.value = "";
  multiPhotoCards.replaceChildren();
  multiPhotoStatus.textContent = "";
 }
}
singleModeButton.addEventListener("click", () => setProductPhotoMode("single"));
multipleModeButton.addEventListener("click", () => setProductPhotoMode("multiple"));

multiPhotoInput.addEventListener("change", () => {
 const files = [...(multiPhotoInput.files || [])];
 multiPhotoCards.replaceChildren();
 multiPhotoStatus.textContent = "";
 if (!files.length) return;
 files.forEach((file, index) => {
  const card = document.createElement("fieldset");
  card.style.cssText = "display:grid;grid-template-columns:110px minmax(0,1fr);gap:10px;margin:12px 0;padding:12px;border:1px solid #d1d5db;border-radius:8px";
  const image = document.createElement("img");
  image.src = URL.createObjectURL(file);
  image.alt = file.name;
  image.style.cssText = "width:100px;height:100px;object-fit:contain;background:#f8fafc;border-radius:6px";
  card.append(image);
  const fields = document.createElement("div");
  fields.style.cssText = "display:grid;gap:7px;min-width:0";
  const makeInput = (labelText, type, value, required = false) => {
   const label = document.createElement("label");
   label.textContent = labelText;
   const input = document.createElement(type === "textarea" ? "textarea" : "input");
   if (type !== "textarea") input.type = type;
   input.value = value || "";
   input.required = required;
   if (type === "number") { input.min = "0"; input.step = "0.01"; }
   input.style.marginTop = "4px";
   label.append(input);
   fields.append(label);
   return input;
  };
  const name = makeInput("Product name", "text", file.name.replace(/\.[^.]+$/, ""), true);
  const brand = makeInput("Brand", "text", "", false);
  const category = makeInput("Category", "text", "", false);
  const description = makeInput("Description", "textarea", "", false);
  const price = makeInput("Price (₹)", "number", "", true);
  const discount = makeInput("Discount (%)", "number", "0", false);
  const stockLabel = document.createElement("label");
  stockLabel.textContent = "Stock availability";
  const stock = document.createElement("select");
  stock.innerHTML = '<option value="in_stock">In Stock</option><option value="out_of_stock">Out of Stock</option>';
  stockLabel.append(stock);
  fields.append(stockLabel);
  card.append(fields);
  card._productFields = {file,name,brand,category,description,price,discount,stock};
  multiPhotoCards.append(card);
 });
 multiPhotoStatus.textContent = files.length + " photo(s) selected. Check each product's details before saving.";
});

multiSaveButton.addEventListener("click", async () => {
 const cards = [...multiPhotoCards.children];
 if (!cards.length) { multiPhotoStatus.textContent = "Select one or more photos first."; return; }
 const rows = cards.map(card => card._productFields);
 const invalid = rows.findIndex(f => !f.name.value.trim() || !f.price.value.trim() || !Number.isFinite(Number(f.price.value)) || Number(f.price.value) < 0);
 if (invalid >= 0) {
  multiPhotoStatus.textContent = "Enter a product name and valid price for photo " + (invalid + 1) + ".";
  rows[invalid].name.focus();
  return;
 }
 multiSaveButton.disabled = true;
 let saved = 0;
 try {
  for (let i = 0; i < rows.length; i++) {
   const f = rows[i];
   multiPhotoStatus.textContent = "Preparing and uploading photo " + (i + 1) + " of " + rows.length + "…";
   const blob = await prepareUploadImage(f.file);
   const extPath = Date.now() + "-" + Math.random().toString(36).slice(2) + ".jpg";
   const uploaded = await db.storage.from("product-images").upload(extPath, blob, {
    contentType: "image/jpeg", cacheControl: "3600", upsert: false
   });
   if (uploaded.error) throw new Error("Photo " + (i + 1) + " upload failed: " + uploaded.error.message);
   const publicUrl = db.storage.from("product-images").getPublicUrl(extPath).data.publicUrl;
   const item = {
    name: f.name.value.trim(),
    brand: f.brand.value.trim(),
    category: f.category.value.trim(),
    description: f.description.value.trim(),
    price: Number(f.price.value),
    discount_percent: Math.max(0, Math.min(100, Number(f.discount.value) || 0)),
    photo_url: publicUrl,
    stock_status: f.stock.value
   };
   const inserted = await db.from("products").insert(item);
   if (inserted.error) {
    await db.storage.from("product-images").remove([extPath]);
    throw new Error("Photo " + (i + 1) + " product save failed: " + inserted.error.message);
   }
   saved++;
  }
  multiPhotoStatus.textContent = "Successfully added " + saved + " products.";
  multiPhotoInput.value = "";
  multiPhotoCards.replaceChildren();
  await loadProducts();
 } catch (error) {
  multiPhotoStatus.textContent = saved + " product(s) saved. " + (error.message || "Upload failed.") + " You can retry the remaining photos.";
  await loadProducts();
 } finally {
  multiSaveButton.disabled = false;
 }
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
 const productRows = data || [];
 $("admin-products").innerHTML = productRows.map((p, index) =>
  `<div class="adminrow" data-product-row="${index}" ${index >= 10 ? "hidden" : ""}>
   <span><input type="checkbox" class="select-product" value="${esc(p.id)}" aria-label="Select ${esc(p.name)}"> <b>${esc(p.name)}</b> · ${esc(p.category||"Uncategorized")} · ₹${Number(p.price).toLocaleString("en-IN")} ${Number(p.discount_percent)>0 ? `· ${Number(p.discount_percent)}% off` : ""} · ${p.stock_status === "out_of_stock" ? "Out of Stock" : "In Stock"}</span>
   <span>
    <button class="secondary" data-edit="${p.id}">Edit</button>
    <button class="danger" data-del="${p.id}">Delete</button>
   </span>
  </div>`
 ).join("") || "No products yet.";

 const toggleProducts = $("toggle-products");
 let showAllProducts = false;
 toggleProducts.style.display = productRows.length > 10 ? "inline-block" : "none";
 toggleProducts.textContent = "Show more (" + Math.max(0, productRows.length - 10) + ")";
 toggleProducts.onclick = () => {
  showAllProducts = !showAllProducts;
  $("admin-products").querySelectorAll("[data-product-row]").forEach((row, index) => {
   row.hidden = !showAllProducts && index >= 10;
  });
  toggleProducts.textContent = showAllProducts ? "Show less" : "Show more (" + (productRows.length - 10) + ")";
 };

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
 const text=String(input||"").replace(/^\uFEFF/,"");
 const sample=text.split(/\r?\n/).find(line=>line.trim())||"";
 const delimiter=(sample.match(/;/g)||[]).length>(sample.match(/,/g)||[]).length?";":",";
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i],next=text[i+1];
  if(quoted){
   if(ch==='"'&&next==='"'){field+='"';i++;}
   else if(ch==='"')quoted=false;
   else field+=ch;
  }else if(ch==='"')quoted=true;
  else if(ch===delimiter){row.push(field);field="";}
  else if(ch==="\n"||ch==="\r"){
   if(ch==="\r"&&next==="\n")i++;
   row.push(field);field="";
   if(row.some(v=>v.trim()))rows.push(row);
   row=[];
  }else field+=ch;
 }
 row.push(field);if(row.some(v=>v.trim()))rows.push(row);
 if(!rows.length)return [];
 const headers=rows.shift().map(v=>v.trim().toLowerCase().replace(/^\uFEFF/,"").replace(/[\s-]+/g,"_"));
 return rows.map(values=>Object.fromEntries(headers.map((key,index)=>[key,String(values[index]||"").trim()])));
}
function importColumn(row,names) {
 for(const name of names){const value=row[name];if(value!==undefined&&String(value).trim())return String(value).trim();}
 return "";
}
function normalizeZipPath(value){
 return String(value||"").replace(/\\/g,"/").split("/").filter(part=>part&&part!==".").join("/").toLowerCase();
}
function findZipImage(zip,imageName){
 const wanted=normalizeZipPath(imageName);
 const entries=Object.values(zip.files).filter(entry=>!entry.dir&&/\.(jpe?g|png|webp|gif)$/i.test(entry.name));
 const exact=entries.filter(entry=>normalizeZipPath(entry.name)===wanted);
 if(exact.length===1)return exact[0];
 if(exact.length>1)throw new Error("Duplicate exact image path in ZIP: "+imageName);
 const base=wanted.split("/").pop();
 const matches=entries.filter(entry=>normalizeZipPath(entry.name).split("/").pop()===base);
 if(matches.length===1)return matches[0];
 if(matches.length>1)throw new Error("Image filename is ambiguous: "+base+". Use its full folder path in image_filename.");
 return null;
}
$("bulk-import-btn").addEventListener("click",async()=>{
 const input=$("bulk-zip"),status=$("bulk-import-status"),button=$("bulk-import-btn");
 const file=input.files&&input.files[0];
 if(!file){status.textContent="Please select the product ZIP file first.";return;}
 if(!window.JSZip){status.textContent="ZIP reader could not load. Refresh and try again.";return;}
 button.disabled=true;let overlay=null;
 try{
  const {data:sessionData,error:sessionError}=await db.auth.getSession();
  if(sessionError||!sessionData.session)throw new Error("Admin session expired. Please log in again.");
  status.textContent="Reading CSV and product images from ZIP…";
  const zip=await JSZip.loadAsync(file);
  const entries=Object.values(zip.files).filter(entry=>!entry.dir);
  const csvEntries=entries.filter(entry=>/\.csv$/i.test(entry.name));
  if(csvEntries.length!==1)throw new Error(csvEntries.length?"ZIP must contain exactly one CSV file.":"CSV file not found. Add one CSV with product name, brand, description and image_filename columns.");
  const csvText=await csvEntries[0].async("string");
  const csvRows=parseImportCSV(csvText);
  if(!csvRows.length)throw new Error("The product CSV is empty or its header/rows could not be read. Save it as UTF-8 CSV and try again.");
  const imageEntries=entries.filter(entry=>/\.(jpe?g|png|webp|gif)$/i.test(entry.name));
  if(!imageEntries.length)throw new Error("No JPG, PNG, WEBP or GIF product images found inside this ZIP.");
  const {data:existing,error:existingError}=await db.from("products").select("name,brand");
  if(existingError)throw existingError;
  const existingKeys=new Set((existing||[]).map(p=>String(p.name||"").trim().toLowerCase()+"|"+String(p.brand||"").trim().toLowerCase()));
  const records=[],usedImages=new Set();
  const imageColumnNames=["image_filename","image_file","image","filename","file_name","photo","photo_filename","image_path","photo_url"];
  for(let index=0;index<csvRows.length;index++){
   const row=csvRows[index];
   const name=importColumn(row,["product_name","product_title","title","name","item_name"]);
   const brand=importColumn(row,["brand","brand_name","manufacturer","company"]);
   const description=importColumn(row,["description","product_description","details","specification","specifications"]);
   const category=importColumn(row,["category","product_category","type"]) || "Hardware";
   const imageName=importColumn(row,imageColumnNames);
   if(!name||!brand)throw new Error("CSV row "+(index+2)+" is missing Product Name or Brand.");
   if(!imageName)throw new Error("CSV row "+(index+2)+" is missing image_filename. Add the exact image filename for every product.");
   const entry=findZipImage(zip,imageName);
   if(!entry)throw new Error("Image not found in ZIP for CSV row "+(index+2)+": "+imageName);
   if(usedImages.has(entry.name))throw new Error("The same image is assigned to more than one CSV row: "+entry.name);
   usedImages.add(entry.name);
   records.push({entry,blob:null,preview:"",name,brand,category,description,removed:false,filename:entry.name.split("/").pop(),suggestion:name});
  }
  if(records.length!==imageEntries.length){
   const unassigned=imageEntries.filter(entry=>!usedImages.has(entry.name)).map(entry=>entry.name.split("/").pop());
   if(unassigned.length)console.warn("ZIP images not listed in CSV (will not be imported):",unassigned);
  }
  for(let i=0;i<records.length;i++){
   const record=records[i];record.blob=await record.entry.async("blob");
   record.preview=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||""));reader.onerror=()=>reject(new Error("Could not preview "+record.filename));reader.readAsDataURL(record.blob);
   });
  }
  overlay=document.createElement("div");
  overlay.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.72);overflow:auto;padding:24px;display:flex;justify-content:center;align-items:flex-start";
  const panel=document.createElement("div");
  panel.style.cssText="background:#fff;color:#222;border-radius:12px;padding:20px;width:min(1100px,100%);margin:auto";
  const heading=document.createElement("h2");heading.textContent="Preview CSV-matched products";panel.appendChild(heading);
  const info=document.createElement("p");info.textContent=records.length+" CSV products matched to ZIP images. Check the details below. Nothing is saved until you click Import Products.";panel.appendChild(info);
  const grid=document.createElement("div");grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px;max-height:65vh;overflow:auto;padding:4px";
  records.forEach(record=>{
   const card=document.createElement("div");card.style.cssText="border:1px solid #ddd;border-radius:9px;padding:10px;min-width:0";
   const img=document.createElement("img");img.src=record.preview;img.alt=record.filename;img.style.cssText="width:100%;height:160px;object-fit:contain;background:#f6f6f6;border-radius:6px";
   const filename=document.createElement("div");filename.textContent=record.filename;filename.style.cssText="font-size:12px;color:#666;margin:6px 0;overflow-wrap:anywhere";
   const makeInput=(labelText,value,multiline)=>{
    const label=document.createElement("label");label.textContent=labelText;label.style.cssText="display:block;font-size:13px;margin:8px 0 3px";
    const field=document.createElement(multiline?"textarea":"input");if(multiline){field.rows=4;field.maxLength=3000;}else field.type="text";
    field.value=value;field.style.cssText="width:100%;box-sizing:border-box;padding:9px;border:1px solid #bbb;border-radius:5px";
    field.addEventListener("input",()=>{record[multiline?"description":labelText==="Product title"?"name":"brand"]=field.value.trim();});
    card.append(label,field);
   };
   card.append(img,filename);makeInput("Product title",record.name,false);makeInput("Brand",record.brand,false);makeInput("Product description",record.description,true);grid.appendChild(card);
  });
  panel.appendChild(grid);
  const actions=document.createElement("div");actions.style.cssText="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap";
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Cancel";cancel.style.cssText="padding:10px 18px;border:1px solid #999;border-radius:6px;background:#fff;color:#222";
  const submit=document.createElement("button");submit.type="button";submit.textContent="Import Products";submit.style.cssText="padding:10px 18px;border:0;border-radius:6px;background:#1769aa;color:#fff";
  actions.append(cancel,submit);panel.appendChild(actions);overlay.appendChild(panel);document.body.appendChild(overlay);
  const closePreview=()=>{if(overlay&&overlay.parentNode)overlay.parentNode.removeChild(overlay);};
  cancel.addEventListener("click",()=>{closePreview();status.textContent="Import cancelled. No products were changed.";});
  submit.addEventListener("click",async()=>{
   const missing=records.filter(r=>!r.name||!r.brand);
   if(missing.length){alert("Please enter Product Name and Brand for every product.");return;}
   const seen=new Set();
   for(const r of records){const key=r.name.toLowerCase()+"|"+r.brand.toLowerCase();if(seen.has(key)){alert("Duplicate product title and brand in CSV: "+r.name);return;}seen.add(key);}
   submit.disabled=true;cancel.disabled=true;closePreview();
   let added=0,skipped=0,failed=0;
   for(let i=0;i<records.length;i++){
    const r=records[i],key=r.name.toLowerCase()+"|"+r.brand.toLowerCase();
    if(existingKeys.has(key)){skipped++;continue;}
    let filePath=null;
    try{
     status.textContent="Uploading "+(i+1)+"/"+records.length+" · "+r.name;
     const sourceFile=new File([r.blob],r.filename,{type:r.blob.type||"image/jpeg"});
     const imageBlob=await prepareUploadImage(sourceFile);
     filePath="zip-import-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".jpg";
     const upload=await db.storage.from("product-images").upload(filePath,imageBlob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
     if(upload.error)throw upload.error;
     const {data:publicData}=db.storage.from("product-images").getPublicUrl(filePath);
     const inserted=await db.from("products").insert({name:r.name,brand:r.brand,category:r.category||"Hardware",description:r.description||"",price:0,discount_percent:0,photo_url:publicData.publicUrl,stock_status:"in_stock"});
     if(inserted.error){await db.storage.from("product-images").remove([filePath]);throw inserted.error;}
     existingKeys.add(key);added++;
    }catch(e){failed++;status.textContent="Failed "+r.name+": "+(e.message||"Unknown error");}
   }
   await loadProducts();
   status.textContent="ZIP import finished. Added: "+added+" · Existing products skipped: "+skipped+" · Failed: "+failed+". CSV products: "+records.length+".";
  });
 }catch(error){if(overlay&&overlay.parentNode)overlay.parentNode.removeChild(overlay);status.textContent="Import stopped: "+(error.message||"Unknown error");}
 finally{button.disabled=false;}
});

// PDF product import with editable preview and OCR fallback for scanned pages.
function pdfPageProductDetails(content,pageNo){
 const lines=(content.items||[]).map(x=>String(x.str||"").replace(/\s+/g," ").trim()).filter(Boolean);
 const joined=lines.join(" ");
 const clean=lines.filter(x=>x.length>=2&&x.length<=160&&!/^www\.|^https?:|^page \d+|^catalogue$/i.test(x)&&!/^(?:sku|code|mrp|price|₹)\b/i.test(x));
 const nameMatch=joined.match(/(?:product\s+name|item\s+name|product)\s*[:：-]\s*([^|;\n]{2,100})/i);
 const brandMatch=joined.match(/(?:brand|manufacturer|make)\s*[:：-]\s*([^|;\n]{2,100})/i);
 const blocked=/\b(size|colour|color|material|finish|specification|catalogue|description|price|mrp|sku|code|model|brand)\b/i;
 const candidates=clean.filter(x=>/[a-z]{3,}/i.test(x)&&!blocked.test(x)&&!/^\d+[\d\s./-]*$/.test(x));
 const name=(nameMatch?nameMatch[1].trim():candidates.sort((a,b)=>{const score=s=>((/[a-z]/i.test(s)?3:0)+(s.length>=5&&s.length<=75?2:0)-(/\b(mm|cm|inch|voltage|watt|pack|qty)\b/i.test(s)?3:0));return score(b)-score(a);})[0]||"").slice(0,120);
 const pick=(patterns)=>{for(const re of patterns){const m=joined.match(re);if(m&&m[1])return m[1].replace(/\s+/g," ").trim().slice(0,120);}return "";};
 const size=pick([/(?:size|length|width|height|dimension|dimensions)\s*[:：-]\s*([a-z0-9 .×x-]{1,60})/i,/\b\d+(?:\.\d+)?\s*(?:mm|cm|inch|inches|in\.?|ft)\b/i]);
 const colour=pick([/(?:colour|color)\s*[:：-]\s*([a-z ,/&-]{2,60})/i]);
 const material=pick([/(?:material|made of)\s*[:：-]\s*([a-z0-9 ,/&-]{2,60})/i]);
 const finish=pick([/(?:finish)\s*[:：-]\s*([a-z0-9 ,/&-]{2,60})/i]);
 const brand=brandMatch?brandMatch[1].trim().slice(0,100):"";
 const useful=clean.filter(x=>x!==name&&x.length>=24&&!/^\s*(?:brand|manufacturer|make)\s*[:：-]/i.test(x));
 const description=suggestProductDescription(name)||(useful.slice(0,6).join(" ").slice(0,1200));
 return {name,brand,description,size,colour,material,finish};
}
const pdfPreview=document.createElement("div");
pdfPreview.id="bulk-pdf-preview";pdfPreview.style.cssText="display:grid;gap:12px;margin-top:14px";
$("bulk-pdf-import-status").insertAdjacentElement("afterend",pdfPreview);
let pdfDraft=[];
function clearPdfDraft(){pdfDraft.forEach(x=>URL.revokeObjectURL(x.url));pdfDraft=[];pdfPreview.replaceChildren();closePdfImagePreview();}
let pdfImageViewer=null;
function closePdfImagePreview(){
 if(pdfImageViewer){pdfImageViewer.remove();pdfImageViewer=null;}
}
function openPdfImagePreview(item){
 closePdfImagePreview();
 const overlay=document.createElement("div");
 overlay.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:18px";
 overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Product image preview");
 const panel=document.createElement("div");
 panel.style.cssText="position:relative;width:min(100%,1100px);height:min(92vh,900px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px";
 const close=document.createElement("button");close.type="button";close.textContent="Close ✕";close.className="secondary";close.style.cssText="align-self:flex-end;background:#fff;color:#111";
 close.onclick=closePdfImagePreview;
 const image=document.createElement("img");image.src=item.url;image.alt="PDF page "+item.page+" full preview";image.style.cssText="max-width:100%;max-height:calc(92vh - 58px);object-fit:contain;background:#fff;border-radius:8px";
 const caption=document.createElement("div");caption.textContent="Page "+item.page+" · "+(item.name||"Product image");caption.style.cssText="color:#fff;text-align:center";
 panel.append(close,image,caption);overlay.append(panel);
 overlay.addEventListener("click",e=>{if(e.target===overlay)closePdfImagePreview();});
 document.addEventListener("keydown",handlePdfViewerEscape);
 function handlePdfViewerEscape(e){if(e.key==="Escape"){closePdfImagePreview();document.removeEventListener("keydown",handlePdfViewerEscape);}}
 pdfImageViewer=overlay;document.body.append(overlay);close.focus();
}
function showPdfDraft(){
 pdfPreview.replaceChildren();
 const h=document.createElement("h3");h.textContent="Preview and edit products ("+pdfDraft.length+" pages)";pdfPreview.append(h);
 const note=document.createElement("p");note.className="muted";note.textContent="ஒவ்வொரு page-மும் ஒரு product image. Name, Brand, Description சரிபார்த்து தேவையில்லாத page-ஐ untick செய்யுங்கள். எதுவும் இன்னும் save ஆகவில்லை.";pdfPreview.append(note);
 pdfDraft.forEach((x)=>{
  const card=document.createElement("div");card.className="adminrow";card.style.cssText="display:grid;grid-template-columns:100px minmax(0,1fr);gap:12px;padding:12px;border:1px solid #ddd;border-radius:8px";
  const img=document.createElement("img");img.src=x.url;img.alt="PDF page "+x.page+" — select to view larger";img.title="Click to view full image";img.tabIndex=0;img.setAttribute("role","button");img.style.cssText="width:100%;max-height:140px;object-fit:contain;cursor:zoom-in;border:1px solid #ddd;border-radius:6px;background:#fff";img.onclick=()=>openPdfImagePreview(x);img.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openPdfImagePreview(x);}};
  const fields=document.createElement("div");fields.style.cssText="display:grid;gap:7px;min-width:0";
  const include=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.checked=true;check.style.width="auto";check.onchange=()=>x.include=check.checked;include.append(check,document.createTextNode(" Include page "+x.page));fields.append(include);
  [["Product name","name",120],["Brand","brand",100],["Description","description",3000],["Size","size",120],["Colour","colour",120],["Material","material",120],["Finish","finish",120]].forEach(([label,key,max])=>{const wrap=document.createElement("label");wrap.textContent=label;const el=key==="description"?document.createElement("textarea"):document.createElement("input");if(key==="description")el.rows=3;el.maxLength=max;el.value=x[key]||"";el.placeholder=label+" (leave blank if not shown in PDF)";el.oninput=()=>x[key]=el.value;wrap.append(el);fields.append(wrap);});
  const stockWrap=document.createElement("label");stockWrap.textContent="Stock status (required)";const stock=document.createElement("select");[["","Choose stock status"],["in_stock","In Stock"],["out_of_stock","Out of Stock"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;stock.append(option);});stock.value=x.stockStatus||"";stock.onchange=()=>x.stockStatus=stock.value;stockWrap.append(stock);fields.append(stockWrap);
  const actions=document.createElement("div");actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px";
  const edit=document.createElement("button");edit.type="button";edit.className="secondary";edit.textContent="Edit product";edit.onclick=()=>{const first=fields.querySelector("input,textarea");if(first){first.focus();first.scrollIntoView({behavior:"smooth",block:"center"});}};
  const remove=document.createElement("button");remove.type="button";remove.className="danger";remove.textContent="Remove product";remove.onclick=()=>{if(!confirm("Remove this product from the import preview?"))return;URL.revokeObjectURL(x.url);pdfDraft=pdfDraft.filter(item=>item!==x);showPdfDraft();};
  const view=document.createElement("button");view.type="button";view.className="secondary";view.textContent="View image";view.onclick=()=>openPdfImagePreview(x);actions.append(view,edit,remove);
  const hint=document.createElement("small");hint.textContent=x.ocr?"Scanned page · OCR text (please verify)":"Extracted PDF text (please verify)";fields.append(hint,actions);card.append(img,fields);pdfPreview.append(card);
 });
 const save=document.createElement("button");save.type="button";save.textContent="Import selected products";save.onclick=()=>void savePdfDraft(save);pdfPreview.append(save);
}
async function savePdfDraft(button){
 const status=$("bulk-pdf-import-status"),items=pdfDraft.filter(x=>x.include);
 if(!items.length){status.textContent="Select at least one page.";return;}
 if(items.some(x=>!x.name.trim()||!x.brand.trim())){status.textContent="Every selected page needs a Product name and Brand.";return;}
 if(items.some(x=>!x.stockStatus)){status.textContent="Choose In Stock or Out of Stock for every selected product.";return;}
 button.disabled=true;let added=0,failed=0;
 try{
  const {data:session,error:sessionError}=await db.auth.getSession();if(sessionError||!session.session)throw new Error("Admin session expired. Please log in again.");
  for(let i=0;i<items.length;i++){
   const x=items[i];
   let path=null;
   try{
    status.textContent="Importing "+(i+1)+"/"+items.length+": "+x.name;
    const blob=await prepareUploadImage(new File([x.blob],"pdf-page-"+x.page+".jpg",{type:"image/jpeg"}));
    path="catalogue-pdf-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".jpg";
    const up=await db.storage.from("product-images").upload(path,blob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});if(up.error)throw up.error;
    const {data:pub}=db.storage.from("product-images").getPublicUrl(path);
    const ins=await db.from("products").insert({name:x.name.trim(),brand:x.brand.trim(),category:"Hardware",description:[x.description.trim(),x.size?"Size: "+x.size+".":"",x.colour?"Colour: "+x.colour+".":"",x.material?"Material: "+x.material+".":"",x.finish?"Finish: "+x.finish+".":""].filter(Boolean).join(" ").slice(0,3000)||"Please contact Abbas Hardware for product specifications, sizes and finishes.",price:0,discount_percent:0,photo_url:pub.publicUrl,stock_status:x.stockStatus});
    if(ins.error){await db.storage.from("product-images").remove([path]);throw ins.error;}
    known.add(key);added++;
   }catch(e){failed++;status.textContent="Page "+x.page+" failed: "+(e.message||"Unknown error");}
  }
  await loadProducts();status.textContent="PDF import finished · Added: "+added+" · Failed: "+failed+".";
  if(added||skipped)clearPdfDraft();
 }catch(e){status.textContent="PDF import stopped: "+(e.message||"Unknown error");}
 finally{button.disabled=false;}
}
$("bulk-pdf-import-btn").addEventListener("click",async()=>{
 const file=$("bulk-pdf").files&&$("bulk-pdf").files[0],status=$("bulk-pdf-import-status"),button=$("bulk-pdf-import-btn");
 if(!file){status.textContent="Please select the catalogue PDF first.";return;}
 if(!window.pdfjsLib){status.textContent="PDF reader could not load. Refresh and try again.";return;}
 if(file.size>100*1024*1024){status.textContent="PDF is over 100 MB. Please compress it.";return;}
 clearPdfDraft();button.disabled=true;
 try{
  pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  if(pdf.numPages>100)throw new Error("Maximum supported is 100 pages per preview.");
  const {data:existing,error}=await db.from("products").select("name,brand");if(error)throw error;
  const brands=[...new Set((existing||[]).map(p=>String(p.brand||"").trim()).filter(Boolean))];
  for(let n=1;n<=pdf.numPages;n++){
   status.textContent="Preparing preview "+n+"/"+pdf.numPages+"…";
   const page=await pdf.getPage(n),content=await page.getTextContent();
   let details=pdfPageProductDetails(content,n),ocr=false;
   const raw=(content.items||[]).map(x=>String(x.str||"")).join(" ").trim();
   if(raw.length<35&&window.Tesseract){
    status.textContent="Page "+n+": scanned PDF detected; OCR running…";
    const v=page.getViewport({scale:1.4}),c=document.createElement("canvas");c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
    await page.render({canvasContext:c.getContext("2d"),viewport:v}).promise;
    const result=await Tesseract.recognize(c,"eng"),txt=String(result.data&&result.data.text||"");
    details=pdfPageProductDetails({items:txt.split(/\r?\n/).map(str=>({str}))},n);c.width=0;c.height=0;ocr=true;
   }
   const v=page.getViewport({scale:1.2}),c=document.createElement("canvas");c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
   await page.render({canvasContext:c.getContext("2d"),viewport:v}).promise;
   const blob=await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",.82));c.width=0;c.height=0;if(!blob)throw new Error("Could not render page "+n);
   const searchable=(raw+" "+details.name).toLowerCase(),matches=brands.filter(b=>searchable.includes(b.toLowerCase()));
   pdfDraft.push({page:n,name:details.name,brand:details.brand||(matches.length===1?matches[0]:""),description:details.description,size:details.size,colour:details.colour,material:details.material,finish:details.finish,stockStatus:"",blob,url:URL.createObjectURL(blob),ocr,include:true});
  }
  showPdfDraft();status.textContent="Preview ready. Edit product details and choose pages. Nothing has been saved yet.";
 }catch(e){clearPdfDraft();status.textContent="PDF preview failed: "+(e.message||"Unknown error");}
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
   label.textContent = file.name.replace(/\.pdf$/i, "").replace(/^\d+-/, "").replace(/^[a-f0-9]{8,16}-/i, "").replace(/[-_]+/g, " ");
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
   if (!window.tus || typeof window.tus.Upload !== "function") {
    throw new Error("Resumable upload library did not load. Refresh the page and try again.");
   }
   const session = sessionData.session;
   const projectRef = new URL(window.SUPABASE_URL).hostname.split(".")[0];
   await new Promise((resolve, reject) => {
    const upload = new window.tus.Upload(file, {
     endpoint: "https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable",
     retryDelays: [0, 3000, 5000, 10000, 20000],
     headers: {
      authorization: "Bearer " + session.access_token,
      apikey: window.SUPABASE_ANON_KEY
     },
     uploadDataDuringCreation: true,
     removeFingerprintOnSuccess: true,
     chunkSize: 6 * 1024 * 1024,
     metadata: {
      bucketName: "product-images",
      objectName: path,
      contentType: "application/pdf",
      cacheControl: "3600"
     },
     onError(error) { reject(error); },
     onProgress(bytesUploaded, bytesTotal) {
      const percent = Math.floor(bytesUploaded / bytesTotal * 100);
      partyStatus.textContent = "Uploading catalogue… " + percent + "%";
     },
     onSuccess() { resolve(); }
    });
    upload.findPreviousUploads().then(previous => {
     if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
     upload.start();
    }).catch(reject);
   });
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


/* Company advertisement video manager with in/out trim points. */
const adVideoCompany = $("ad-video-company");
const adVideoDescription = $("ad-video-description");
const adVideoFile = $("ad-video-file");
const adVideoPreview = $("ad-video-preview");
const adVideoStart = $("ad-video-start");
const adVideoEnd = $("ad-video-end");
const adVideoEnabled = $("ad-video-enabled");
const adVideoSave = $("ad-video-save");
const adVideoStatus = $("ad-video-status");
const adVideoList = $("ad-video-list");
const adVideoTrimControls = $("ad-video-trim-controls");
const adVideoDuration = $("ad-video-duration");
let adVideoEditingId = null;
let adVideoDurationSeconds = 0;
let adVideoObjectUrl = null;

function resetAdVideoForm() {
 adVideoEditingId = null;
 adVideoCompany.value = "";
 adVideoDescription.value = "";
 adVideoFile.value = "";
 adVideoStart.value = "0";
 adVideoEnd.value = "0";
 adVideoEnabled.checked = false;
 adVideoPreview.pause();
 adVideoPreview.removeAttribute("src");
 adVideoPreview.load();
 adVideoPreview.style.display = "none";
 adVideoTrimControls.style.display = "none";
 adVideoDuration.textContent = "";
 adVideoSave.textContent = "Save Advertisement Video";
 if (adVideoObjectUrl) URL.revokeObjectURL(adVideoObjectUrl);
 adVideoObjectUrl = null;
}
function clampAdVideoTime(value) {
 const n = Number(value);
 return Number.isFinite(n) ? Math.max(0, Math.min(adVideoDurationSeconds || n, n)) : 0;
}
function syncAdVideoTrim() {
 if (!adVideoPreview.src || !adVideoDurationSeconds) return;
 const start = clampAdVideoTime(adVideoStart.value);
 const end = clampAdVideoTime(adVideoEnd.value);
 adVideoStart.value = start.toFixed(1);
 adVideoEnd.value = end.toFixed(1);
 if (end > start) {
  adVideoPreview.currentTime = start;
  adVideoDuration.textContent = "Full video: " + adVideoDurationSeconds.toFixed(1) + "s · Selected clip: " + (end-start).toFixed(1) + "s";
 } else {
  adVideoDuration.textContent = "End time must be greater than start time.";
 }
}
adVideoFile.addEventListener("change", () => {
 const file = adVideoFile.files && adVideoFile.files[0];
 if (!file) return;
 if (!/^video\/(mp4|webm)$/i.test(file.type) && !/\.(mp4|webm)$/i.test(file.name)) {
  adVideoStatus.textContent = "Please select an MP4 or WebM video.";
  adVideoFile.value = "";
  return;
 }
 if (adVideoObjectUrl) URL.revokeObjectURL(adVideoObjectUrl);
 adVideoObjectUrl = URL.createObjectURL(file);
 adVideoPreview.src = adVideoObjectUrl;
 adVideoPreview.style.display = "block";
 adVideoTrimControls.style.display = "grid";
 adVideoPreview.onloadedmetadata = () => {
  adVideoDurationSeconds = Number.isFinite(adVideoPreview.duration) ? adVideoPreview.duration : 0;
  adVideoStart.value = "0";
  adVideoEnd.value = adVideoDurationSeconds.toFixed(1);
  syncAdVideoTrim();
 };
 adVideoPreview.ontimeupdate = () => {
  const end = Number(adVideoEnd.value);
  if (end > 0 && adVideoPreview.currentTime >= end) adVideoPreview.pause();
 };
 adVideoStatus.textContent = "Video ready. Set Start and End time to choose the part to show on the website.";
});
[adVideoStart, adVideoEnd].forEach(input => input.addEventListener("change", syncAdVideoTrim));
async function loadAdVideos() {
 if (!db || !adVideoList) return;
 adVideoList.textContent = "Loading advertisement videos…";
 const {data,error} = await db.from("advertisement_videos").select("*").order("created_at",{ascending:false});
 if (error) { adVideoList.textContent = "Could not load videos: " + error.message; return; }
 adVideoList.replaceChildren();
 if (!data || !data.length) { adVideoList.textContent = "No advertisement videos saved yet."; return; }
 data.forEach(item => {
  const row = document.createElement("div");
  row.className = "adminrow";
  row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap";
  const details = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = item.company_name + (item.enabled ? " · ON WEBSITE" : " · Hidden");
  const meta = document.createElement("p");
  meta.className = "muted";
  meta.textContent = "Clip: " + Number(item.start_seconds).toFixed(1) + "s – " + Number(item.end_seconds).toFixed(1) + "s" + (item.description ? " · " + item.description : "");
  details.append(title,meta);
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
  const edit = document.createElement("button");
  edit.type = "button"; edit.className = "secondary"; edit.textContent = "Edit / Trim";
  edit.onclick = () => {
   adVideoEditingId = item.id;
   adVideoCompany.value = item.company_name || "";
   adVideoDescription.value = item.description || "";
   adVideoStart.value = Number(item.start_seconds || 0).toFixed(1);
   adVideoEnd.value = Number(item.end_seconds || 0).toFixed(1);
   adVideoEnabled.checked = !!item.enabled;
   adVideoFile.value = "";
   adVideoDurationSeconds = 0;
   adVideoPreview.pause();
   adVideoPreview.src = db.storage.from("product-images").getPublicUrl(item.storage_path).data.publicUrl;
   adVideoPreview.style.display = "block";
   adVideoTrimControls.style.display = "grid";
   adVideoPreview.onloadedmetadata = () => {
    adVideoDurationSeconds = adVideoPreview.duration || 0;
    adVideoPreview.currentTime = clampAdVideoTime(adVideoStart.value);
    syncAdVideoTrim();
   };
   adVideoPreview.ontimeupdate = () => {
    const end = Number(adVideoEnd.value);
    if (end > 0 && adVideoPreview.currentTime >= end) adVideoPreview.pause();
   };
   adVideoSave.textContent = "Update Advertisement Video";
   adVideoStatus.textContent = "Edit the trim points and save. Select a new file only if you want to replace the video.";
   document.getElementById("advertisement-video-panel").scrollIntoView({behavior:"smooth"});
  };
  const toggle = document.createElement("button");
  toggle.type = "button"; toggle.className = "secondary"; toggle.textContent = item.enabled ? "Hide" : "Show";
  toggle.onclick = async () => {
   toggle.disabled = true;
   const changed = await db.from("advertisement_videos").update({enabled:!item.enabled}).eq("id",item.id);
   if (changed.error) adVideoStatus.textContent = "Update failed: " + changed.error.message;
   else adVideoStatus.textContent = item.enabled ? "Video hidden from website." : "This video is now visible on the website.";
   await loadAdVideos();
  };
  const del = document.createElement("button");
  del.type = "button"; del.className = "danger"; del.textContent = "Delete";
  del.onclick = async () => {
   if (!confirm("Delete this advertisement video permanently?")) return;
   del.disabled = true;
   const removed = await db.storage.from("product-images").remove([item.storage_path]);
   if (removed.error) { adVideoStatus.textContent = "File delete failed: " + removed.error.message; del.disabled=false; return; }
   const deleted = await db.from("advertisement_videos").delete().eq("id",item.id);
   if (deleted.error) { adVideoStatus.textContent = "Record delete failed: " + deleted.error.message; return; }
   adVideoStatus.textContent = "Advertisement video deleted.";
   await loadAdVideos();
  };
  actions.append(edit,toggle,del);
  row.append(details,actions);
  adVideoList.append(row);
 });
}
adVideoSave.addEventListener("click", async () => {
 const company = adVideoCompany.value.trim();
 const description = adVideoDescription.value.trim();
 const file = adVideoFile.files && adVideoFile.files[0];
 if (!company) { adVideoStatus.textContent = "Enter the company name."; return; }
 if (!adVideoEditingId && !file) { adVideoStatus.textContent = "Select an MP4 or WebM video first."; return; }
 const start = Number(adVideoStart.value), end = Number(adVideoEnd.value);
 if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) { adVideoStatus.textContent = "End time must be greater than Start time."; return; }
 if (adVideoDurationSeconds && end > adVideoDurationSeconds + .1) { adVideoStatus.textContent = "End time cannot exceed the video duration."; return; }
 adVideoSave.disabled = true;
 adVideoStatus.textContent = "Saving advertisement video…";
 try {
  const {data:sessionData,error:sessionError} = await db.auth.getSession();
  if (sessionError || !sessionData || !sessionData.session) throw new Error("Admin session expired. Please sign in again.");
  let storagePath = null;
  if (file) {
   if (file.size > 250 * 1024 * 1024) throw new Error("Video is over 250 MB. Please compress it and try again.");
   const ext = file.name.toLowerCase().endsWith(".webm") ? "webm" : "mp4";
   const safe = company.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "company";
   storagePath = "advertisements/videos/" + Date.now() + "-" + Math.random().toString(36).slice(2,10) + "-" + safe + "." + ext;
   if (!window.tus || typeof window.tus.Upload !== "function") throw new Error("Resumable upload library did not load. Refresh and try again.");
   const projectRef = new URL(window.SUPABASE_URL).hostname.split(".")[0];
   const mime = ext === "webm" ? "video/webm" : "video/mp4";
   await new Promise((resolve,reject) => {
    const upload = new window.tus.Upload(file,{
     endpoint:"https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable",
     retryDelays:[0,3000,5000,10000,20000],
     headers:{authorization:"Bearer "+sessionData.session.access_token,apikey:window.SUPABASE_ANON_KEY},
     uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,chunkSize:6*1024*1024,
     metadata:{bucketName:"product-images",objectName:storagePath,contentType:mime,cacheControl:"3600"},
     onError:reject,
     onProgress:(sent,total)=>{adVideoStatus.textContent="Uploading video… "+Math.floor(sent/total*100)+"%";},
     onSuccess:resolve
    });
    upload.findPreviousUploads().then(previous=>{if(previous.length)upload.resumeFromPreviousUpload(previous[0]);upload.start();}).catch(reject);
   });
  }
  const values = {company_name:company,description,start_seconds:start,end_seconds:end,enabled:adVideoEnabled.checked};
  let result;
  if (adVideoEditingId) {
   if (storagePath) {
    const old = await db.from("advertisement_videos").select("storage_path").eq("id",adVideoEditingId).single();
    if (old.error) throw old.error;
    values.storage_path = storagePath;
    result = await db.from("advertisement_videos").update(values).eq("id",adVideoEditingId).select("id").single();
    if (!result.error) await db.storage.from("product-images").remove([old.data.storage_path]);
   } else result = await db.from("advertisement_videos").update(values).eq("id",adVideoEditingId).select("id").single();
  } else {
   values.storage_path = storagePath;
   result = await db.from("advertisement_videos").insert(values);
  }
  if (result.error) {
   if (storagePath) await db.storage.from("product-images").remove([storagePath]);
   throw result.error;
  }
  adVideoStatus.textContent = "Advertisement video saved successfully.";
  resetAdVideoForm();
  await loadAdVideos();
 } catch (error) {
  adVideoStatus.textContent = "Save failed: " + (error.message || "Please try again.");
 } finally { adVideoSave.disabled = false; }
});

async function loadWebsiteVisits(){const host=document.getElementById("website-visits");if(!host||!db)return;host.textContent="Loading visitor activity…";const {data,error}=await db.from("website_visits").select("visitor_id,page_path,page_title,referrer,created_at").order("created_at",{ascending:false}).limit(500);if(error){host.textContent="Could not load visitor activity: "+error.message;return;}host.replaceChildren();const unique=new Set((data||[]).map(x=>x.visitor_id));const summary=document.createElement("p");summary.className="muted";summary.textContent=(data||[]).length+" page visits · "+unique.size+" distinct anonymous browsers (latest 500 visits)";host.append(summary);if(!data||!data.length){summary.textContent+=" · New visits will appear here.";return;}const search=document.createElement("input");search.type="search";search.placeholder="Search page or visitor ID";search.style.cssText="width:100%;max-width:440px;margin:8px 0;padding:10px";host.append(search);const list=document.createElement("div");host.append(list);const rows=data.map(item=>{const row=document.createElement("div");row.className="adminrow";const title=document.createElement("strong");title.textContent=item.page_title||item.page_path||"Website page";const meta=document.createElement("p");meta.className="muted";meta.textContent=new Date(item.created_at).toLocaleString("en-IN")+" · "+item.page_path+" · "+item.visitor_id.slice(0,20);row.append(title,meta);if(item.referrer){const ref=document.createElement("small");ref.textContent="From: "+item.referrer;row.append(ref);}return {row,item};});const render=()=>{list.replaceChildren();const term=search.value.trim().toLowerCase();rows.filter(({item})=>[item.page_path,item.page_title,item.visitor_id,item.referrer].some(v=>String(v||"").toLowerCase().includes(term))).forEach(({row})=>list.append(row));};search.addEventListener("input",render);render();}
