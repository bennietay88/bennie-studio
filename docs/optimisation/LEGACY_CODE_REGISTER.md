# Legacy code register

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.


| Candidate | Evidence | Decision |
| --- | --- | --- |
| `src/components/funnels/SimpleFunnelAddonPortal.tsx` | No imports/callers; `tests/simple-funnel-addon.test.ts` explicitly asserts the retired duplicate portal is absent from `App.tsx` and routes users through `FunnelPlansPortal`. | Removed; regression assertion now checks file absence. |
| `@google/generative-ai` | Repository search found no SDK import or use; `src/lib/gemini.ts` sends authenticated requests to `/api/ai/generate`. | Removed from manifest and lockfile. |
| Five duplicate JPEG pairs | Identical SHA-256 pairs from baseline; paths may be referenced in templates or persisted content. | Retain pending full URL/reference compatibility plan. |
| Zero-incoming graph candidates | `src/main.tsx` is an HTML entrypoint; declaration files and plugin/registry surfaces need separate handling. | Do not delete based on graph output. |

