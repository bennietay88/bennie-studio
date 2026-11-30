import assert from "node:assert/strict";
import test from "node:test";
import { fetchAllSupabaseRows } from "../src/lib/paginatedSupabaseRows.js";

test("Supabase row reader includes rows beyond the default response cap", async () => {
  const rows = Array.from({ length: 1001 }, (_, i) => ({ id: i + 1 }));
  const ranges: Array<[number, number]> = [];
  const result = await fetchAllSupabaseRows(() => {
    let range: [number, number] = [0, 0];
    const query: any = {
      range(start: number, end: number) { range = [start, end]; ranges.push(range); return query; },
      then(resolve: (value: any) => unknown, reject: (error: unknown) => unknown) {
        return Promise.resolve({ data: rows.slice(range[0], range[1] + 1), error: null }).then(resolve, reject);
      },
    };
    return query;
  });

  assert.deepEqual(ranges, [[0, 999], [1000, 1999]]);
  assert.equal(result.length, 1001);
  assert.equal(result.at(-1).id, 1001);
});

test("Supabase row reader propagates page errors instead of returning a partial list", async () => {
  let call = 0;
  await assert.rejects(
    fetchAllSupabaseRows(() => {
      const page = call++;
      const query: any = {
        range() { return query; },
        then(resolve: (value: any) => unknown, reject: (error: unknown) => unknown) {
          const result = page === 0
            ? { data: Array.from({ length: 1000 }, (_, i) => ({ id: i + 1 })), error: null }
            : { data: null, error: new Error("page failed") };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    }),
    /page failed/,
  );
});
