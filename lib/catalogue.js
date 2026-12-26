const fs = require("node:fs");
const path = require("node:path");
const origin = "https://abbas-hardware-website.vercel.app";
function config() {
  const source = fs.readFileSync(path.join(process.cwd(), "config.js"), "utf8");
  const read = name => {
    const match = source.match(new RegExp("window\\." + name + "\\s*=\\s*(\"(?:\\\\.|[^\"\\\\])*\")"));
    if (!match) throw new Error("Catalogue configuration unavailable");
    return JSON.parse(match[1]);
  };
  return { url: read("SUPABASE_URL"), key: read("SUPABASE_ANON_KEY") };
}
async function products(params) {
  const { url, key } = config();
  const endpoint = new URL("/rest/v1/products", url);
  endpoint.search = new URLSearchParams(params).toString();
  const response = await fetch(endpoint, { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!response.ok) throw new Error("Catalogue unavailable");
  return response.json();
}
const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const productUrl = id => origin + "/product/" + encodeURIComponent(String(id));
module.exports = { origin, products, escape, productUrl };
