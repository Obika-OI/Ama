import express, { type Request, type Response } from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import { attachBabyMonitorWebSocket } from "./server/monitorHub";
import adminRoutes from "./server/routes/admin";
import aiRoutes from "./server/routes/ai";
import babyNameRoutes from "./server/routes/babyNames";
import communityRoutes from "./server/routes/community";
import marketplaceRoutes from "./server/routes/marketplace";
import omugwoRoutes from "./server/routes/omugwo";
import syncRoutes from "./server/routes/sync";
import { liveStore } from "./server/store";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const PORT = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 3000;
const CANONICAL_SITE_URL = "https://amababycare.com";

function resolveCanonicalOrigin(req: Request): string {
  const configured = String(process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (configured && !configured.includes("ais-pre-") && !configured.includes("ais-dev-") && !configured.includes("localhost")) {
    return configured;
  }
  const forwardedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  if (
    forwardedHost &&
    !forwardedHost.startsWith("localhost") &&
    !forwardedHost.startsWith("127.") &&
    !forwardedHost.startsWith("ais-pre-") &&
    !forwardedHost.startsWith("ais-dev-")
  ) {
    return `https://${forwardedHost}`;
  }
  return CANONICAL_SITE_URL;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Download-Options", "noopen");

  if (req.path.startsWith("/api/")) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    const secFetchSite = req.headers["sec-fetch-site"];
    const origin = req.headers.origin;
    const host = req.headers.host;

    if (secFetchSite === "cross-site" && typeof origin === "string") {
      try {
        const originUrl = new URL(origin);
        if (host && originUrl.host !== host) {
          return res.status(403).json({
            error: "Forbidden: Cross-origin access is disabled.",
          });
        }
      } catch {
        return res.status(403).json({ error: "Invalid request origin." });
      }
    }
  } else {
    res.setHeader("X-Robots-Tag", "index, follow");
  }

  next();
});

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));

app.get("/ads.txt", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send("google.com, pub-5528750606185925, DIRECT, f08c47fec0942fa0\n");
});

app.get("/robots.txt", (req: Request, res: Response) => {
  const origin = resolveCanonicalOrigin(req);
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.send(
    [
      "# Robots.txt for Ama Baby",
      "# Allow full search engine, AdSense, and crawler indexing on all public pages and assets",
      "",
      "User-agent: Mediapartners-Google",
      "Allow: /",
      "",
      "User-agent: AdsBot-Google",
      "Allow: /",
      "",
      "User-agent: AdsBot-Google-Mobile",
      "Allow: /",
      "",
      "User-agent: Googlebot",
      "Allow: /",
      "Disallow: /api/",
      "",
      "User-agent: Googlebot-Image",
      "Allow: /",
      "",
      "User-agent: Bingbot",
      "Allow: /",
      "Disallow: /api/",
      "",
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      "",
    ].join("\n")
  );
});

app.get("/sitemap.xml", (req: Request, res: Response) => {
  const origin = resolveCanonicalOrigin(req);
  const sitemapPath = path.join(process.cwd(), "public", "sitemap.xml");
  try {
    let xml = fs.readFileSync(sitemapPath, "utf-8");
    xml = xml.replaceAll(CANONICAL_SITE_URL, origin);

    const publishedCmsArticles = liveStore.cmsArticles.filter((a) => a.status === "published" && a.slug);
    if (publishedCmsArticles.length > 0) {
      const extraEntries = publishedCmsArticles
        .filter((a) => !xml.includes(`/blog/${a.slug}<`))
        .map(
          (a) =>
            `  <url>\n    <loc>${escapeXml(`${origin}/blog/${a.slug}`)}</loc>\n    <lastmod>${escapeXml(
              (a.updatedAt || a.publishedDate || new Date().toISOString()).slice(0, 10)
            )}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>`
        )
        .join("\n");
      if (extraEntries) {
        xml = xml.replace("</urlset>", `${extraEntries}\n</urlset>`);
      }
    }

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(xml);
  } catch {
    res.sendFile(sitemapPath);
  }
});

app.get("/llms.txt", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.sendFile(path.join(process.cwd(), "public", "llms.txt"));
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    service: "Ama Baby Care Backend",
    timestamp: new Date().toISOString(),
    aiReady: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.get("/api/client-ip", (req: Request, res: Response) => {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket.remoteAddress || "127.0.0.1";
  res.json({ ip });
});

app.use(aiRoutes);
app.use(communityRoutes);
app.use(marketplaceRoutes);
app.use(syncRoutes);
app.use(babyNameRoutes);
app.use(omugwoRoutes);
app.use(adminRoutes);

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = http.createServer(app);
  attachBabyMonitorWebSocket(server);

  server.listen(PORT, "0.0.0.0", () => {
    console.info(`Ama Baby Care server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
