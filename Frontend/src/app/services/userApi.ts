/* src/app/services/userApi.ts */
import { request } from './apiClient';

export interface PersonalizationData {
  id?: number;
  user_id: number;
  base_style: string;
  warm: string;
  enthusiastic: string;
  headers_and_lists: string;
  emoji: string;
  fast_answers: boolean;
  custom_instructions: string;
  nickname: string;
  occupation: string;
  more_about_me: string;
  save_memories: boolean;
  reference_history: boolean;
  /** Selected full-product theme id (see theme/themes.ts). */
  ui_theme?: string;
}

export function getPersonalization(userId: number): Promise<PersonalizationData> {
  return request<PersonalizationData>(`/personalization/${userId}`);
}

export function updatePersonalization(userId: number, data: Partial<PersonalizationData>): Promise<PersonalizationData> {
  return request<PersonalizationData>(`/personalization/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}
