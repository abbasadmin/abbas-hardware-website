const { origin, products, escape: esc, productUrl } = require("../lib/catalogue");
module.exports = async (req, res) => {
  try {
    const urls = [origin + "/"];
    for (let offset = 0; ; offset += 500) {
      const rows = await products({ select:"id", order:"id.asc", limit:"500", offset:String(offset) });
      urls.push(...rows.map(row => productUrl(row.id)));
      if (rows.length < 500) break;
    }
    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls.map(url => '<url><loc>' + esc(url) + '</loc></url>').join("") + '</urlset>';
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.status(200).send(xml);
  } catch {
    res.status(503).send("Sitemap temporarily unavailable");
  }
};
