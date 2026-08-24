/* src/app/services/projectApi.ts */
import { request } from "./apiClient";

export interface MyProject {
  projectId: string;
  projectName: string;
  myRole: string | null;
  totalDrawings: number;
  status: string | null;
  currentOpenOrder: number | null;
  location: string | null;
}

export const projectApi = {
  listMyProjects: () => request<{ success: boolean; projects: MyProject[] }>(`/pmg/my-projects`),
};
