
const $ = id => document.getElementById(id);

const valid = window.SUPABASE_URL &&
 !window.SUPABASE_URL.includes("PASTE_") &&
 window.SUPABASE_ANON_KEY &&
 !window.SUPABASE_ANON_KEY.includes("PASTE_");

let db = null;
let selectedImage = null;

if (valid) {
 db = window.supabase.createClient(
  window.SUPABASE_URL,
  window.SUPABASE_ANON_KEY
 );
} else {
 $("login-msg").textContent =
  "Setup required: connect Supabase first.";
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
 if (!db) return;

 const username = $("username").value.trim();

 if (username.toLowerCase() !==
  window.ADMIN_USERNAME.toLowerCase()) {
  $("login-msg").textContent =
   "Invalid username or password.";
  return;
 }

 const email = username + "@abbas-hardware.local";

 const { error } = await db.auth.signInWithPassword({
  email,
  password: $("password").value
 });

 $("login-msg").textContent = error
  ? "Login failed. Check username/password."
  : "";

 if (!error) {
  $("login-panel").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  loadProducts();
  loadProductInterest();
 }
});

$("logout").onclick = async () => {
 await db.auth.signOut();
 location.reload();
};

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

  const safeName = selectedImage.name.replace(
   /[^a-zA-Z0-9._-]/g, "_"
  );

  const filePath = Date.now() + "-" + safeName;

  const { error: uploadError } = await db.storage
   .from("product-images")
   .upload(filePath, selectedImage);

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
