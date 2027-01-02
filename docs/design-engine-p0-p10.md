# Design engine P0–P10 release scope

The design lab uses the actual shared renderer. Thirty illustrative drafts are generated from ten synthetic industry briefs; each brief has three layout recipes. No real customers, paid work, ratings, or results are implied.

## Generator composition search (four-direction release)
- Fast mode keeps a single low-latency composition. Premium and brand-led modes explore four deterministic structures: industry default, reordered alternate, proof-led and story-led. This is actual section-order variation, not colour swapping.
- Every selected design pack is validated against the full approved catalogue at form submission; the picker, schema and generator share one allowlist. A pack can expose several approved section-specific variations while its default recipe remains stable.
- Candidate ranking combines design QA, hierarchy, visual variety, conversion clarity, proof integrity, identity preservation and AI-template risk. Structural novelty contributes only a small tie-break weight; a novel but unsafe or weak candidate cannot beat a materially stronger safe candidate.
- Image QA inspects real, non-placeholder media references and alt text instead of treating the words `image` or `gallery` in JSON keys as proof that a site has imagery.

## Verification
- npm run test:design
- node --import tsx --test tests/design-concepts.test.ts
- npm run test:design:matrix (30 designs × desktop and mobile Chromium; screenshots attached to Playwright HTML report)
- CI automatically enables the 60-render matrix for changes to the renderer, composition engine, design packs or lab. The browser shards retain their screenshot reports as artifacts for manual review.
- Inspect the screenshots manually before claiming premium visual quality. Structural fingerprints are section/variant signatures, not visual perceptual similarity or conversion measurements.
- Preview /design-lab, compare concepts, and open the individual live studies. The selector in /generate-preview supports all twelve packs. New business quick concepts are local, unsaved drafts; full preview generation ranks distinct eligible concepts, and staff/customer can inspect up to three and explicitly save an alternative through the existing verified preview endpoint. The original share and order context are not switched until a save is confirmed; sparse source evidence may yield fewer eligible concepts. Prospect outreach passes a recommended direction and never sends automatically.

## Scope boundaries
No commerce engine, custom booking availability, paid client results, or arbitrary bespoke layout renderer is added. Existing customer sites are not migrated or republished. Industry-specific education and technology architectures reuse existing enquiry forms with tailored request prompts; process timelines and media/bento layouts use real renderer components. Appointment requests disclose that availability must be confirmed. Existing-site redesign preserves source identity constraints. Browser audit output and production deployment must be verified separately.

## Visual defect correction (pack version 1.1.0)
- The design lab and its design-study renderer are excluded from platform marketing analytics and cookie banners; the main marketing site and real published customer consent controls remain intact.
- Twelve dedicated hero compositions replace shared fallback layouts for newly generated versioned pack sites. Existing published legacy packs retain their original hero renderer.
- Layout uses container-width-responsive typography, untruncated mobile names and explicitly paired contrast-safe CTA colors.
- All study briefs use local assets: existing approved illustrative photography for renovation, dental, accounting, dining, wellness, education and portrait studio, and studio-authored SVG illustrations for retail and technology. These are illustrative assets, not commissioned client work. No stock photos are automatically injected into real customer sites.
- The 60-render matrix checks actual composition markers, image decoding, heading overflow, heading size, CTA contrast, brand truncation and absence of the sales cookie banner. Visually review the new captures before merging.

## Faster design iteration and failure isolation
The first v1.1.0 browser run found that WebsiteRenderer's normalized theme omitted designPackId and designPackVersion, preventing the versioned component from rendering. The fix retains those fields; source-led hero protection reads the original website theme. Existing legacy packs remain on the legacy renderer.
Run `npm run test:design:quick` for four representative concepts and gallery navigation on desktop and mobile (10 tests) while iterating. The full CI still checks all 60 renders and all required application regressions before merge. Design matrix tests are independent, shard-parallel, and retry-free; CI stops on the first failed test in a design-sensitive run and cancels sibling shards. Passing runs preserve coverage. A single artifact per shard retains visual diagnostics rather than duplicate archives. Use `E2E_PREBUILT=1` only with a build of the exact current tree.
