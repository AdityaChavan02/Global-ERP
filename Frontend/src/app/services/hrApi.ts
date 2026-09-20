/* src/app/services/hrApi.ts */
import { request } from './apiClient';

/**
 * API services for HR Department
 */

export function getEmployees() {
  return request('/hr/employees');
}
