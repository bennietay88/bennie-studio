import { publicRouteHtml } from "./scripts/public-route-html";
import { unifiedPortfolioArtwork } from "./scripts/unified-portfolio-artwork";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig, loadEnv } from "vite";
import { normalizeZodDocumentationComments } from "./scripts/normalize-zod-comments";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  // A Stripe publishable key is safe for the browser; secret keys never are.
  // Support the existing Vercel variable names without exposing arbitrary envs.
  const publicStripePublishableKey = [
    env.VITE_STRIPE_PUBLISHABLE_KEY,
    env.STRIPE_PUBLISHABLE_KEY,
    env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  ].find((value) => typeof value === "string" && /^pk_(?:live|test)_[A-Za-z0-9]+$/.test(value)) || "";
  return {
    plugins: [
      {
        name: "normalize-zod-documentation-comments",
        enforce: "pre",
        transform(code, id) {
          const normalized = normalizeZodDocumentationComments(code, id);
          return normalized === code ? null : { code: normalized, map: null };
        },
      },
      // React 19 hoists Helmet titles instead of replacing static HTML titles.
      // Keep one title owner for every application route, including lazy routes.
      {
        name: "single-document-title",
        enforce: "pre",
        resolveId(source, importer) {
          if (source !== "react-helmet-async" || !importer) return null;
          const normalized = importer.replaceAll("\\", "/").split("?")[0];
          if (!normalized.includes("/src/") || normalized.endsWith("/src/lib/managedHelmet.tsx")) return null;
          return path.resolve(__dirname, "src/lib/managedHelmet.tsx");
        },
      },
      unifiedPortfolioArtwork(),
      publicRouteHtml(),
      react(),
      tailwindcss(),
    ],
    // Vercel prebuilt deployments run outside the hosted build environment.
    // Define public browser configuration explicitly so values loaded from
    // .env.production.local are embedded in the Vite bundle.
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(
        env.VITE_SUPABASE_URL || "",
      ),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(
        env.VITE_SUPABASE_ANON_KEY || "",
      ),
      "import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY": JSON.stringify(
        publicStripePublishableKey,
      ),
    },
    resolve: {
      alias: {
        "@/src": path.resolve(__dirname, "./src"),
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      manifest: true,
      // Keep heavy admin/editor/chart dependencies out of the initial public
      // chunk. Routes are already lazy-loaded; these stable vendor boundaries
      // make that split effective in production and improve cache reuse.
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, "index.html"),
          pricing: path.resolve(__dirname, "pricing/index.html"),
          generatePreview: path.resolve(__dirname, "generate-preview/index.html"),
          ...Object.fromEntries(["dental-clinic","renovation-contractor","professional-advisory","tuition-centre","beauty-wellness","accounting-firm"].map((slug) => ["case_"+slug.replace(/-/g,"_"), path.resolve(__dirname,"case-studies","showcase",slug,"index.html")])),
          ...Object.fromEntries(["services","about","resources","contact","templates","how-it-works","case-studies","website-audit","dental-clinics","clinic-website-design","renovation-contractor-website-design","beauty-salon-website-design","tuition-centre-website-design","consultant-website-design","professional-services-website-design","accounting-firm-website-design","local-service-website-design","book-demo","privacy","terms","cookie-policy","data-processing-agreement","subprocessors","acceptable-use-policy"].map((slug) => [slug.replace(/-/g, "_"), path.resolve(__dirname, slug, "index.html")])),
        },
        output: {
          manualChunks: {
            "vendor-react": ["react", "react-dom", "react-router-dom"],
            // Let Rollup share UI dependencies by their actual usage rather than
            // forcing every private icon and animation into the public entry.
            "vendor-supabase": ["@supabase/supabase-js"],
            "vendor-head": ["react-helmet-async"],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== "true",
    },
  };
});
