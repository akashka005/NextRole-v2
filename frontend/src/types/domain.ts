export type EvidenceClassification =
  | 'direct_match'
  | 'equivalent_match'
  | 'partial_match'
  | 'missing_evidence'
  | 'uncertain_match';

export type ClaimVerificationState =
  | 'verified'
  | 'partially_supported'
  | 'unsupported'
  | 'user_edited'
  | 'accepted'
  | 'rejected';

export type AgentStageId =
  | 'ingestion_redaction'
  | 'jd_analysis'
  | 'skill_gap'
  | 'resume_tailoring'
  | 'interview_prep'
  | 'battlecard'
  | 'quality_verification';

export type AgentStageStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'retrying'
  | 'failed'
  | 'skipped';

export type ProjectStatus =
  | 'draft'
  | 'running'
  | 'completed'
  | 'partial'
  | 'failed';

export type ApplicationStatus =
  | 'saved'
  | 'applied'
  | 'assessment'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'withdrawn';

export interface BackendContract {
  version: string;
  aiProvider: string;
  aiModel: string;
  maxResumeBytes: number;
  acceptedMimeTypes: string[];
  acceptedExtensions: string[];
  minJdChars: number;
  maxJdChars: number;
}

export interface WorkspaceSummary {
  id: string;
  createdAt: string;
  lastActiveAt: string;
  retentionDays: number;
  inactivityDeleteDays: number;
  storageBytes: number;
  projectCount: number;
  applicationCount: number;
  executionCount: number;
}

export interface ResumeExcerpt {
  id: string;
  section: string;
  location: string;
  text: string;
  skillsMentioned: string[];
}

export interface RedactionReport {
  redactedFields: string[];
  redactedCount: number;
  originalCharCount: number;
  extractedSectionCount: number;
}

export interface JobRequirement {
  id: string;
  title: string;
  category: 'technical' | 'domain' | 'leadership' | 'experience' | 'education';
  priority: 'must_have' | 'preferred';
  weight: number;
  jdExcerpt: string;
  whyItMatters: string;
}

export interface EvidenceMatch {
  id: string;
  requirementId: string;
  classification: EvidenceClassification;
  confidence: number;
  rationale: string;
  supportingExcerptIds: string[];
  gapNote?: string;
}

export interface EvidenceGraphNode {
  id: string;
  type: 'requirement' | 'excerpt' | 'skill' | 'claim';
  label: string;
  sublabel?: string;
  status?: string;
}

export interface EvidenceGraphEdge {
  id: string;
  source: string;
  target: string;
  relation: 'supported_by' | 'demonstrates' | 'grounds' | 'missing';
  strength: number;
}

export interface ScoreDimension {
  id: string;
  label: string;
  score: number;
  weight: number;
  explanation: string;
  matchedCount: number;
  totalCount: number;
}

export interface AnalysisSummary {
  targetRole: string;
  targetCompany: string;
  seniorityLevel: string;
  overallScore: number;
  scoreDisclaimer: string;
  evidenceCoveragePct: number;
  dimensions: ScoreDimension[];
  strengths: Array<{ title: string; detail: string; excerptIds: string[] }>;
  priorityGaps: Array<{ title: string; detail: string; priority: 'high' | 'medium' | 'low' }>;
  resumeSummary: string;
  nextSteps: Array<{ title: string; route: string; reason: string }>;
}

export interface SkillGapItem {
  id: string;
  skill: string;
  category: string;
  importance: 'critical' | 'important' | 'nice_to_have';
  status: 'demonstrated' | 'partially_demonstrated' | 'missing';
  whyRequired: string;
  existingEvidence: string;
  supportingExcerptIds: string[];
  missingEvidence: string;
  improvementPlan: string;
  learningResources: Array<{ title: string; type: string; focus: string }>;
}

export interface TailoredClaim {
  id: string;
  sectionId: string;
  originalText: string;
  tailoredText: string;
  transformationReason: string;
  sourceExcerptIds: string[];
  requirementIds: string[];
  verificationState: ClaimVerificationState;
  verificationNote: string;
  userEditedText?: string;
  updatedAt: string;
}

export interface ResumeSection {
  id: string;
  title: string;
  order: number;
  originalSummary: string;
  tailoredSummary: string;
  claims: TailoredClaim[];
}

export interface AtsFeedbackItem {
  id: string;
  category: 'keywords' | 'structure' | 'clarity' | 'quantification';
  severity: 'pass' | 'warning' | 'action';
  message: string;
  suggestion: string;
}

export interface ResumeStudioData {
  candidateLabel: string;
  targetHeadline: string;
  sections: ResumeSection[];
  atsScore: number;
  atsFeedback: AtsFeedbackItem[];
}

export interface InterviewQuestion {
  id: string;
  category: 'technical' | 'behavioral' | 'project_specific' | 'role_specific';
  question: string;
  whyItMatters: string;
  relevantSkills: string[];
  suggestedFramework: string;
  supportingExcerptIds: string[];
  supportingExperienceNote: string;
  followUps: string[];
}

export interface BattlecardData {
  targetCompany: string;
  targetRole: string;
  candidateIntroduction: string;
  strongestProjects: Array<{
    title: string;
    impact: string;
    relevance: string;
    excerptIds: string[];
  }>;
  keyTechnicalConcepts: Array<{
    concept: string;
    angle: string;
  }>;
  likelyQuestions: Array<{
    question: string;
    anchorPoint: string;
  }>;
  behavioralExamples: Array<{
    theme: string;
    situation: string;
    action: string;
    result: string;
  }>;
  potentialWeaknesses: Array<{
    gap: string;
    mitigation: string;
  }>;
  questionsToAsk: string[];
  finalChecklist: Array<{ id: string; label: string; checked: boolean }>;
}

export interface RoadmapMilestone {
  id: string;
  order: number;
  skill: string;
  title: string;
  description: string;
  estimatedDuration: string;
  priority: 'high' | 'medium' | 'low';
  supportingRequirementIds: string[];
  deliverables: string[];
  completed: boolean;
}

export interface QualityVerificationReport {
  totalClaims: number;
  verifiedClaims: number;
  partiallySupportedClaims: number;
  unsupportedClaims: number;
  userEditedClaims: number;
  acceptedClaims: number;
  rejectedClaims: number;
  groundedScore: number;
  auditSummary: string;
  flaggedClaimIds: string[];
}

export interface AgentStageRecord {
  id: AgentStageId;
  name: string;
  description: string;
  status: AgentStageStatus;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  retryCount: number;
  traceId: string;
  inputSummary?: string;
  outputSummary?: string;
  validationResult?: {
    passed: boolean;
    notes: string[];
  };
  errorMessage?: string;
}

export interface AgentExecutionRecord {
  id: string;
  projectId: string;
  projectTitle: string;
  status: 'queued' | 'running' | 'completed' | 'partial' | 'failed';
  startedAt: string;
  completedAt?: string;
  currentStageId?: AgentStageId;
  stages: AgentStageRecord[];
  eventSeq: number;
}

export interface MockInterviewTurn {
  id: string;
  questionNumber: number;
  question: string;
  focusSkill: string;
  candidateAnswer?: string;
  evaluation?: {
    clarityScore: number;
    evidenceAlignment: 'strong' | 'moderate' | 'weak';
    strengths: string[];
    improvements: string[];
    referencedEvidence: string;
    followUpQuestion: string;
  };
  answeredAt?: string;
}

export interface MockInterviewSession {
  id: string;
  projectId: string;
  startedAt: string;
  completedAt?: string;
  status: 'active' | 'completed';
  turns: MockInterviewTurn[];
  summary?: {
    overallAssessment: string;
    topStrengths: string[];
    priorityImprovements: string[];
    readinessNote: string;
  };
}

export interface CareerProject {
  id: string;
  title: string;
  targetRole: string;
  targetCompany: string;
  createdAt: string;
  updatedAt: string;
  status: ProjectStatus;
  resumeFileName: string;
  resumeMimeType: string;
  resumeRawText: string;
  jobDescriptionText: string;
  analysisConfig: {
    strictEvidenceMode: boolean;
    redactPii: boolean;
    includeMockPrep: boolean;
  };
  latestExecutionId?: string;
  redactionReport?: RedactionReport;
  resumeExcerpts: ResumeExcerpt[];
  requirements: JobRequirement[];
  evidenceMatches: EvidenceMatch[];
  evidenceGraph: {
    nodes: EvidenceGraphNode[];
    edges: EvidenceGraphEdge[];
  };
  analysis?: AnalysisSummary;
  skillGaps: SkillGapItem[];
  resumeStudio?: ResumeStudioData;
  interviewQuestions: InterviewQuestion[];
  battlecard?: BattlecardData;
  roadmap: RoadmapMilestone[];
  qualityReport?: QualityVerificationReport;
  mockSessions: MockInterviewSession[];
}

export interface ApplicationRecord {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  location: string;
  url: string;
  appliedDate: string;
  updatedAt: string;
  notes: string;
  projectId?: string;
}

export interface WorkspaceData {
  id: string;
  tokenHash: string;
  createdAt: string;
  lastActiveAt: string;
  retentionDays: number;
  inactivityDeleteDays: number;
  projects: CareerProject[];
  executions: AgentExecutionRecord[];
  applications: ApplicationRecord[];
}
