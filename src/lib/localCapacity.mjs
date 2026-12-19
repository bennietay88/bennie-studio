/** Bounded working-store capacity for at least a year of planned use.
 * Actual capacity depends on activity and file size; never discard audit rows. */
export const REVENUE_ROW_LIMIT=12000;
export const REVENUE_PACKET_RESERVE=1000;
export const DEMAND_ROW_LIMIT=5000;
export const SALES_DEAL_LIMIT=5000;
export const SALES_EXPERIMENT_LIMIT=1000;
export const RESOURCES_TASK_LIMIT=4000;
export const SOCIAL_SCHEDULE_LIMIT=1500;
export function capacityStatus(count,limit){return {count,limit,remaining:Math.max(0,limit-count),warning:count>=Math.floor(limit*.8)};}
