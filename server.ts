import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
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
import securityRoutes from "./server/routes/security";
import syncRoutes from "./server/routes/sync";
import { buildStrictCspHeader, generateCspNonce } from "./server/csp";
import { matchPublicContentRoute, renderPublicOrGatedHtml } from "./server/ssrPublicPages";
import { hydratePublicStoreFromFirestore, liveStore } from "./server/store";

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

const STATIC_EXT_RE = /\.[a-z0-9]{1,8}$/i;

function isHtmlPageRequest(req: Request): boolean {
  if (req.method !== "GET") return false;
  if (
    req.path.startsWith("/api/") ||
    req.path.startsWith("/@") ||
    req.path.startsWith("/src/") ||
    req.path.startsWith("/node_modules/") ||
    req.path.startsWith("/assets/")
  ) {
    return false;
  }
  return !STATIC_EXT_RE.test(req.path);
}

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Download-Options", "noopen");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()");

  if (req.path.startsWith("/api/")) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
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
  } else if (isHtmlPageRequest(req)) {
    const isPublic = Boolean(matchPublicContentRoute(req.path));
    res.setHeader("X-Robots-Tag", isPublic ? "index, follow" : "noindex, nofollow");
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
      "# Allow indexing on public content pages only; exclude gated/logged-in workspace and admin routes",
      "",
      "User-agent: Mediapartners-Google",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin-studio",
      "Disallow: /dashboard",
      "Disallow: /home",
      "Disallow: /monitor",
      "Disallow: /settings",
      "",
      "User-agent: AdsBot-Google",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin-studio",
      "Disallow: /dashboard",
      "Disallow: /home",
      "Disallow: /monitor",
      "Disallow: /settings",
      "",
      "User-agent: AdsBot-Google-Mobile",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin-studio",
      "Disallow: /dashboard",
      "Disallow: /home",
      "Disallow: /monitor",
      "Disallow: /settings",
      "",
      "User-agent: Googlebot",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin-studio",
      "Disallow: /dashboard",
      "Disallow: /home",
      "Disallow: /monitor",
      "Disallow: /settings",
      "Disallow: /journal",
      "Disallow: /feeding",
      "Disallow: /sleep",
      "Disallow: /community",
      "Disallow: /mother-care",
      "Disallow: /notifications",
      "Disallow: /reminders",
      "Disallow: /ai-meal-planner",
      "Disallow: /activities",
      "",
      "User-agent: Googlebot-Image",
      "Allow: /",
      "",
      "User-agent: Bingbot",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin-studio",
      "Disallow: /dashboard",
      "Disallow: /home",
      "Disallow: /monitor",
      "Disallow: /settings",
      "",
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin-studio",
      "Disallow: /dashboard",
      "Disallow: /home",
      "Disallow: /monitor",
      "Disallow: /settings",
      "Disallow: /journal",
      "Disallow: /feeding",
      "Disallow: /sleep",
      "Disallow: /community",
      "Disallow: /mother-care",
      "Disallow: /notifications",
      "Disallow: /reminders",
      "Disallow: /ai-meal-planner",
      "Disallow: /activities",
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
    appUrlConfigured: Boolean(process.env.APP_URL),
    adminSessionSecretEnvConfigured: Boolean(process.env.ADMIN_SESSION_SECRET),
    mapsApiKeyConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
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
app.use(securityRoutes);

async function startServer() {
  void hydratePublicStoreFromFirestore().catch(() => {});
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (!isHtmlPageRequest(req)) {
        next();
        return;
      }
      const accept = String(req.headers.accept || "");
      if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
        next();
        return;
      }
      try {
        const indexPath = path.join(process.cwd(), "index.html");
        const rawTemplate = fs.readFileSync(indexPath, "utf-8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const origin = resolveCanonicalOrigin(req);
        const cspNonce = generateCspNonce();
        const rendered = renderPublicOrGatedHtml({
          templateHtml: transformed,
          reqPath: req.path,
          origin,
          cmsPages: liveStore.cmsPages,
          cmsArticles: liveStore.cmsArticles,
          cspNonce,
        });
        res.setHeader(
          "Content-Security-Policy",
          buildStrictCspHeader({
            nonce: cspNonce,
            isPublicContentPage: rendered.isPublicContentPage,
          })
        );
        res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").end(rendered.html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const distTemplate = fs.readFileSync(path.join(distPath, "index.html"), "utf-8");
    app.use(express.static(distPath, { index: false }));
    app.get("*all", (req: Request, res: Response) => {
      const origin = resolveCanonicalOrigin(req);
      const cspNonce = generateCspNonce();
      const rendered = renderPublicOrGatedHtml({
        templateHtml: distTemplate,
        reqPath: req.path,
        origin,
        cmsPages: liveStore.cmsPages,
        cmsArticles: liveStore.cmsArticles,
        cspNonce,
      });
      res.setHeader(
        "Content-Security-Policy",
        buildStrictCspHeader({
          nonce: cspNonce,
          isPublicContentPage: rendered.isPublicContentPage,
        })
      );
      res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(rendered.html);
    });
  }

  const server = http.createServer(app);
  attachBabyMonitorWebSocket(server);

  server.listen(PORT, "0.0.0.0", () => {
    console.info(`Ama Baby Care server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
