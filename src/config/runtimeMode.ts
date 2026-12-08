/**
 * Parses the VITE_ENABLE_DEV_PANEL build-time flag.
 * Defaults to enabled (true) unless explicitly set to false / 'false' / '0'.
 */
export function parseDevPanelEnabledFlag(raw: unknown): boolean {
  if (raw === false) return false;
  if (raw === undefined || raw === null) return true;
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  return true;
}

export const IS_DEV_PANEL_ENABLED: boolean = parseDevPanelEnabledFlag(
  import.meta.env.VITE_ENABLE_DEV_PANEL
);
