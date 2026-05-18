/* src/app/services/adminApi.ts */
import { request } from './apiClient';

/**
 * API services for Admin Department
 */

export function getAdminDashboard() {
  return request('/admin/dashboard');
}
