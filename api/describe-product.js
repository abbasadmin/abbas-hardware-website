const SUPABASE_URL = "https://srmdsovcapmgftjmkjzs.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_5ueWtgFkVVWOfOfoBUX43A_eTgUmiS5";
const ADMIN_EMAIL = "abbasadmin@abbas-hardware.local";
const MODEL = "google/gemini-2.5-flash-lite";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Vary", "Authorization");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Please sign in again." });

    const userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth }
    });
    if (!userResponse.ok) return res.status(401).json({ error: "Admin session expired. Please sign in again." });
    const user = await userResponse.json();
    if (!user || String(user.email || "").toLowerCase() !== ADMIN_EMAIL) {
      return res.status(403).json({ error: "Only the Abbas Hardware admin can generate descriptions." });
    }

    const body = req.body || {};
    const image = String(body.imageDataUrl || "");
    const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match || match[2].length > 7_000_000) {
      return res.status(400).json({ error: "Please choose a JPG, PNG or WebP product image under 5 MB." });
    }

    const name = String(body.name || "").trim().slice(0, 120);
    const brand = String(body.brand || "").trim().slice(0, 80);
    const category = String(body.category || "").trim().slice(0, 80);
    const gatewayToken = process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;
    if (!gatewayToken) return res.status(503).json({ error: "AI service is not connected to this Vercel deployment yet." });

    const prompt = [
      "You write accurate, professional English product descriptions for an Indian hardware and furniture-fittings shop.",
      "Inspect the supplied product image carefully and identify only what is clearly visible.",
      "Write one concise, customer-friendly paragraph (about 35–65 words) describing the product, its likely use and visible design/material/finish only when reasonably identifiable.",
      "Do not invent a brand, model, dimensions, material, load capacity, compatibility, certifications, warranty or specifications that cannot be verified from the image.",
      "If the exact product is uncertain, describe its visible form and ask the customer to confirm specifications with Abbas Hardware rather than guessing.",
      "Do not include a heading, SKU/code, price, markdown, bullet list or promotional claims.",
      name ? "Product name supplied by admin: " + name : "",
      brand ? "Brand: " + brand : "",
      category ? "Category: " + category : ""
    ].filter(Boolean).join("\n");

    const aiResponse = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + gatewayToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 180,
        messages: [{
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: image } }
          ]
        }]
      }),
      signal: AbortSignal.timeout(30000)
    });

    const result = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) {
      const status = aiResponse.status;
      const message = status === 402 ? "AI Gateway credits or budget are not available. Please check Vercel AI Gateway billing."
        : status === 401 ? "AI Gateway authentication is not ready for this deployment."
        : status === 429 ? "AI service is busy. Please try again in a moment."
        : "Could not generate a description right now. Please try again.";
      return res.status(status >= 500 ? 503 : status).json({ error: message });
    }

    const description = String(result.choices?.[0]?.message?.content || "").trim();
    if (!description) return res.status(502).json({ error: "AI returned an empty description. Please try again." });
    return res.status(200).json({ description: description.replace(/^["']|["']$/g, "").slice(0, 1200) });
  } catch (error) {
    return res.status(500).json({ error: error && error.name === "TimeoutError" ? "Description generation timed out. Please try again." : "Description generation failed. Please try again." });
  }
};
