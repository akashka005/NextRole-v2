import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { AppShell } from './components/layout/AppShell';
import { ToastHost } from './components/ui/Primitives';
import { EntryPage } from './features/onboarding/EntryPage';
import { WorkspaceOverviewPage } from './features/workspace/WorkspaceOverviewPage';
import { ProjectsListPage } from './features/projects/ProjectsListPage';
import { NewProjectPage } from './features/projects/NewProjectPage';
import { ProjectOverviewPage } from './features/projects/ProjectOverviewPage';
import { AnalysisOverviewPage } from './features/analysis/AnalysisOverviewPage';
import { EvidenceIntelligencePage } from './features/evidence/EvidenceIntelligencePage';
import { SkillGapPage } from './features/skill-gap/SkillGapPage';
import { ResumeStudioPage } from './features/resume-studio/ResumeStudioPage';
import { InterviewPrepPage } from './features/interview-prep/InterviewPrepPage';
import { BattlecardPage } from './features/battlecard/BattlecardPage';
import { LearningRoadmapPage } from './features/roadmap/LearningRoadmapPage';
import { MockInterviewPage } from './features/mock-interview/MockInterviewPage';
import { ApplicationTrackerPage } from './features/tracker/ApplicationTrackerPage';
import { AgentObservatoryPage } from './features/agent-observatory/AgentObservatoryPage';
import { WorkspaceSettingsPage } from './features/settings/WorkspaceSettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
          <Route path="/" element={<EntryPage />} />

          <Route element={<AppShell />}>
            <Route path="/workspace" element={<WorkspaceOverviewPage />} />
            <Route path="/projects" element={<ProjectsListPage />} />
            <Route path="/projects/new" element={<NewProjectPage />} />
            <Route path="/projects/:id" element={<ProjectOverviewPage />} />
            <Route path="/projects/:id/analysis" element={<AnalysisOverviewPage />} />
            <Route path="/projects/:id/evidence" element={<EvidenceIntelligencePage />} />
            <Route path="/projects/:id/skills" element={<SkillGapPage />} />
            <Route path="/projects/:id/resume" element={<ResumeStudioPage />} />
            <Route path="/projects/:id/interview" element={<InterviewPrepPage />} />
            <Route path="/projects/:id/battlecard" element={<BattlecardPage />} />
            <Route path="/projects/:id/roadmap" element={<LearningRoadmapPage />} />
            <Route path="/projects/:id/mock-interview" element={<MockInterviewPage />} />
            <Route path="/tracker" element={<ApplicationTrackerPage />} />
            <Route path="/activity" element={<AgentObservatoryPage />} />
            <Route path="/settings" element={<WorkspaceSettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastHost />
      </BrowserRouter>
    </QueryClientProvider>
    </MotionConfig>
  );
}
