/* src/app/services/designApi.ts */
import { request } from './apiClient';

/**
 * API services for Design Department
 */

export function getDesignProjects() {
  return request('/design/projects');
}
