export const ADMIN_HOME_PATH = "/admin";
export const ADMIN_LOGIN_PATH = "/admin/login";
export const ADMIN_LEADS_PATH = "/admin/leads";
export const ADMIN_ANALYTICS_PATH = "/admin/analytics";
export const ADMIN_AUTOMATIONS_PATH = "/admin/automations";
export const ADMIN_WEBHOOKS_PATH = "/admin/webhooks";
export const ADMIN_JOBS_PATH = "/admin/jobs";
export const ADMIN_OPERATIONS_PATH = "/admin/operations";
export const ADMIN_SETTINGS_PATH = "/admin/settings";
export const PUBLIC_SUCCESS_PATH = "/success";

export function adminLeadPath(id: string): string {
  return `${ADMIN_LEADS_PATH}/${encodeURIComponent(id)}`;
}
