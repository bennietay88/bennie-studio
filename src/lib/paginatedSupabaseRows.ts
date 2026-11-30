export const SUPABASE_PAGE_SIZE = 1000;

/** Read every row from a stable, ordered Supabase query without hitting its per-request row cap. */
export async function fetchAllSupabaseRows(createQuery: () => any): Promise<any[]> {
  const allRows: any[] = [];
  for (let offset = 0; ; offset += SUPABASE_PAGE_SIZE) {
    const { data, error } = await createQuery().range(offset, offset + SUPABASE_PAGE_SIZE - 1);
    if (error) throw error;
    const page = data || [];
    allRows.push(...page);
    if (page.length < SUPABASE_PAGE_SIZE) return allRows;
  }
}
