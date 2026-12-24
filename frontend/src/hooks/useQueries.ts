import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api/client';
import type { AgentStageId, ApplicationRecord } from '../types/domain';

export const queryKeys = {
  contract: ['contract'] as const,
  workspace: ['workspace'] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  executions: ['executions'] as const,
  execution: (id: string) => ['executions', id] as const,
  tracker: ['tracker'] as const,
};

export function useContractQuery() {
  return useQuery({
    queryKey: queryKeys.contract,
    queryFn: api.getContract,
    staleTime: 1000 * 60 * 10,
  });
}

export function useWorkspaceQuery() {
  return useQuery({
    queryKey: queryKeys.workspace,
    queryFn: api.getCurrentWorkspace,
    retry: (count, error) => {
      if (error instanceof ApiError && error.status === 401) return false;
      return count < 1;
    },
    staleTime: 1000 * 30,
  });
}

export function useCreateWorkspaceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createWorkspace,
    onSuccess: (ws) => {
      qc.setQueryData(queryKeys.workspace, ws);
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.executions });
      void qc.invalidateQueries({ queryKey: queryKeys.tracker });
    },
  });
}

export function useUpdateWorkspaceSettingsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updateWorkspaceSettings,
    onSuccess: (ws) => {
      qc.setQueryData(queryKeys.workspace, ws);
    },
  });
}

export function useDeleteWorkspaceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteWorkspace,
    onSuccess: () => {
      qc.clear();
    },
  });
}

export function useProjectsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.projects,
    queryFn: api.listProjects,
    enabled,
  });
}

export function useProjectQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.project(id || ''),
    queryFn: () => api.getProject(id!),
    enabled: Boolean(id),
  });
}

export function useCreateProjectMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createProject,
    onSuccess: ({ project }) => {
      qc.setQueryData(queryKeys.project(project.id), project);
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.executions });
      void qc.invalidateQueries({ queryKey: queryKeys.workspace });
    },
  });
}

export function useDeleteProjectMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteProject,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.workspace });
    },
  });
}

export function useStartExecutionMutation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fromStageId?: AgentStageId) => api.startExecution(projectId, fromStageId),
    onSuccess: (exec) => {
      qc.setQueryData(queryKeys.execution(exec.id), exec);
      void qc.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.executions });
    },
  });
}

export function useExecutionsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.executions,
    queryFn: api.listExecutions,
    enabled,
  });
}

export function useExecutionQuery(execId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.execution(execId || ''),
    queryFn: () => api.getExecution(execId!),
    enabled: Boolean(execId),
  });
}

export function useUpdateClaimMutation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      claimId,
      action,
      editedText,
    }: {
      claimId: string;
      action: 'accept' | 'reject' | 'edit' | 'reset';
      editedText?: string;
    }) => api.updateClaim(projectId, claimId, { action, editedText }),
    onSuccess: (project) => {
      qc.setQueryData(queryKeys.project(projectId), project);
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
    },
  });
}

export function useUpdateSectionSummaryMutation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      sectionId,
      tailoredSummary,
    }: {
      sectionId: string;
      tailoredSummary: string;
    }) => api.updateSectionSummary(projectId, sectionId, tailoredSummary),
    onSuccess: (project) => {
      qc.setQueryData(queryKeys.project(projectId), project);
    },
  });
}

export function useToggleMilestoneMutation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ milestoneId, completed }: { milestoneId: string; completed: boolean }) =>
      api.toggleMilestone(projectId, milestoneId, completed),
    onSuccess: (project) => {
      qc.setQueryData(queryKeys.project(projectId), project);
    },
  });
}

export function useToggleBattlecardCheckMutation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, checked }: { itemId: string; checked: boolean }) =>
      api.toggleBattlecardCheck(projectId, itemId, checked),
    onSuccess: (project) => {
      qc.setQueryData(queryKeys.project(projectId), project);
    },
  });
}

export function useTrackerQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.tracker,
    queryFn: api.listApplications,
    enabled,
  });
}

export function useCreateApplicationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Omit<ApplicationRecord, 'id' | 'updatedAt'>) =>
      api.createApplication(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tracker });
      void qc.invalidateQueries({ queryKey: queryKeys.workspace });
    },
  });
}

export function useUpdateApplicationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      appId,
      payload,
    }: {
      appId: string;
      payload: Partial<Omit<ApplicationRecord, 'id' | 'updatedAt'>>;
    }) => api.updateApplication(appId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tracker });
    },
  });
}

export function useDeleteApplicationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteApplication,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tracker });
      void qc.invalidateQueries({ queryKey: queryKeys.workspace });
    },
  });
}