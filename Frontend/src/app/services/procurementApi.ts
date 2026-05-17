/* src/app/services/procurementApi.ts */
import { request } from './apiClient';

/**
 * API services for Procurement Department
 */

export function getVendorList() {
  return request('/procurement/vendors');
}
