import { z } from "zod";

// Zod's optional JIT probe uses `new Function`, which strict production CSPs
// correctly block and report as a console error. Browser entry points load
// this bootstrap before the app so schema validation uses the CSP-safe path.
z.config({ jitless: true });
