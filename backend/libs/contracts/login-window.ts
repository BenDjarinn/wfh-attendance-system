export const EMPLOYEE_LOGIN_COOLDOWN = 'EMPLOYEE_LOGIN_COOLDOWN' as const;
export const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';
export type LoginWindow = { retryAt: string | null };
