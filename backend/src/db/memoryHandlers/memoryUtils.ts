/**
 * Shared helpers for in-memory SQL adapter handlers
 */

export function hasNoDemoFilter(upper: string): boolean {
  return upper.includes('IS_DEMO, 0) = 0') || upper.includes('IS_DEMO = 0');
}

export function isNotDemoRow(row: any): boolean {
  return Number(row?.is_demo || 0) === 0;
}
