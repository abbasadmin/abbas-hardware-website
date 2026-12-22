const $=id=>document.getElementById(id);
const valid=window.SUPABASE_URL&&!window.SUPABASE_URL.includes("PASTE_")&&window.SUPABASE_ANON_KEY&&!window.SUPABASE_ANON_KEY.includes("PASTE_");
let db=null;
if(valid) db=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
else $("login-msg").textContent="Setup required: connect Supabase first. Follow SETUP.md.";
$("login-form").addEventListener("submit",async e=>{
 e.preventDefault(); if(!db)return;
 const username=$("username").value.trim();
 if(username.toLowerCase()!==window.ADMIN_USERNAME.toLowerCase()){$("login-msg").textContent="Invalid username or password.";return;}
 // Supabase Auth uses an internal email alias for the chosen username.
 const email=username+"@abbas-hardware.local";
 const {error}=await db.auth.signInWithPassword({email,password:$("password").value});
 $("login-msg").textContent=error?"Login failed. Check username/password and Supabase setup.":"";
 if(!error){$("login-panel").classList.add("hidden");$("dashboard").classList.remove("hidden");loadProducts();}
});
$("logout").onclick=async()=>{await db.auth.signOut();location.reload();};
$("product-form").addEventListener("submit",async e=>{
 e.preventDefault();const id=$("product-id").value;
 const item={name:$("name").value.trim(),brand:$("brand").value.trim(),category:$("category").value.trim(),price:Number($("price").value),photo_url:$("photo").value.trim()||null};
 const result=id?await db.from("products").update(item).eq("id",id):await db.from("products").insert(item);
 if(result.error){alert("Save failed: "+result.error.message);return;}clearForm();loadProducts();
});
$("cancel-edit").onclick=clearForm;
function clearForm(){$("product-form").reset();$("product-id").value="";}
async function loadProducts(){const {data,error}=await db.from("products").select("*").order("created_at",{ascending:false});if(error){$("admin-products").textContent=error.message;return;}
 $("admin-products").innerHTML=(data||[]).map(p=>`<div class="adminrow"><span><b>${esc(p.name)}</b> · ₹${Number(p.price).toLocaleString("en-IN")}</span><span><button class="secondary" data-edit="${p.id}">Edit</button> <button class="danger" data-del="${p.id}">Delete</button></span></div>`).join("")||"No products yet.";
 $("admin-products").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{const p=data.find(x=>String(x.id)===b.dataset.edit);$("product-id").value=p.id;$("name").value=p.name;$("brand").value=p.brand||"";$("category").value=p.category||"";$("price").value=p.price;$("photo").value=p.photo_url||"";window.scrollTo(0,0);});
 $("admin-products").querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(confirm("Delete this product?")){const {error}=await db.from("products").delete().eq("id",b.dataset.del);if(error)alert(error.message);else loadProducts();}});
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
