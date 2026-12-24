import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardPaste,
  FileText,
  Loader2,
  Shield,
  Upload,
} from 'lucide-react';
import { api } from '../../api/client';
import { useContractQuery, useCreateProjectMutation } from '../../hooks/useQueries';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { Button, PageHeader, formatBytes } from '../../components/ui/Primitives';
import { LiquidToggle } from '../../components/ui/RareMotion';

export function NewProjectPage() {
  const navigate = useNavigate();
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const { data: contract } = useContractQuery();
  const createProject = useCreateProjectMutation();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [resumeFileName, setResumeFileName] = useState('');
  const [resumeMimeType, setResumeMimeType] = useState('text/plain');
  const [resumeSizeBytes, setResumeSizeBytes] = useState<number | null>(null);
  const [resumeText, setResumeText] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [targetCompany, setTargetCompany] = useState('');
  const [jdText, setJdText] = useState('');
  const [strictEvidenceMode, setStrictEvidenceMode] = useState(true);
  const [redactPii, setRedactPii] = useState(true);
  const [includeMockPrep, setIncludeMockPrep] = useState(true);

  const maxBytes = contract?.maxResumeBytes ?? 5 * 1024 * 1024;
  const acceptedExts = contract?.acceptedExtensions ?? ['.pdf', '.docx', '.txt', '.md'];
  const minJdChars = contract?.minJdChars ?? 80;
  const maxJdChars = contract?.maxJdChars ?? 25000;

  const resumeValid = resumeText.trim().length >= 50;
  const jdValid = jdText.trim().length >= minJdChars && jdText.trim().length <= maxJdChars;

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    if (file.size > maxBytes) {
      setUploadError(
        `File exceeds maximum size of ${formatBytes(maxBytes)}. Please upload a smaller file.`
      );
      return;
    }
    const ext = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
    if (!acceptedExts.includes(ext)) {
      setUploadError(
        `Unsupported format "${ext}". Accepted formats: ${acceptedExts.join(', ')}.`
      );
      return;
    }

    setUploading(true);
    try {
      const extracted = await api.uploadResumeFile(file);
      setResumeFileName(extracted.fileName);
      setResumeMimeType(extracted.mimeType);
      setResumeSizeBytes(extracted.sizeBytes);
      setResumeText(extracted.extractedText);
      pushToast({
        title: 'Resume extracted',
        description: `${extracted.fileName} (${extracted.charCount.toLocaleString()} characters)`,
        tone: 'success',
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to extract resume file.');
    } finally {
      setUploading(false);
    }
  };

  const handlePasteJd = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setJdText(text);
        pushToast({ title: 'Job description pasted from clipboard', tone: 'neutral' });
      }
    } catch {
      pushToast({
        title: 'Clipboard access unavailable',
        description: 'Press Ctrl+V / Cmd+V directly inside the editor.',
        tone: 'warning',
      });
    }
  };

  const handleStartAnalysis = async () => {
    if (!resumeValid || !jdValid) return;
    try {
      const { project } = await createProject.mutateAsync({
        title:
          targetRole && targetCompany
            ? `${targetRole} — ${targetCompany}`
            : targetRole || 'Career Analysis Project',
        targetRole: targetRole.trim() || undefined,
        targetCompany: targetCompany.trim() || undefined,
        resumeFileName: resumeFileName || 'pasted-resume.txt',
        resumeMimeType,
        resumeRawText: resumeText.trim(),
        jobDescriptionText: jdText.trim(),
        analysisConfig: {
          strictEvidenceMode,
          redactPii,
          includeMockPrep,
        },
        startImmediately: true,
      });

      pushToast({
        title: 'Analysis pipeline started',
        description: 'Streaming live stage updates from the backend orchestrator.',
        tone: 'success',
      });
      navigate(`/projects/${project.id}`);
    } catch (err) {
      pushToast({
        title: 'Unable to start analysis',
        description: err instanceof Error ? err.message : 'Please verify your inputs.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <PageHeader
        kicker="New Career Project"
        title="Intake & Evidence Configuration"
        editorialTitle
        description="Provide your source resume and target job description. Nothing is submitted until you confirm on Step 3."
      />
      <ol className="grid grid-cols-3 gap-3" aria-label="Project creation steps">
        {[
          { num: 1 as const, label: 'Resume Source', done: resumeValid },
          { num: 2 as const, label: 'Job Description', done: jdValid },
          { num: 3 as const, label: 'Review & Launch', done: false },
        ].map((item) => {
          const active = step === item.num;
          return (
            <li key={item.num}>
              <button
                type="button"
                onClick={() => {
                  if (
                    item.num === 1 ||
                    (item.num === 2 && resumeValid) ||
                    (item.num === 3 && resumeValid && jdValid)
                  ) {
                    setStep(item.num);
                  }
                }}
                className={`w-full text-left p-4 rounded-[20px] border-apple transition-all cursor-pointer ${active
                    ? 'bg-white dark:bg-[#171717] ring-1 ring-[#F75001] shadow-[0_8px_24px_-12px_rgba(247,80,1,0.35)]'
                    : 'bg-[#F5F5F7] dark:bg-[#121212] hover:bg-[#EBEBEF] dark:hover:bg-[#171717]'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono-data text-[11px] font-medium ${active ? 'text-[#F75001]' : 'text-[#86868B] dark:text-[#737373]'
                      }`}
                  >
                    Step 0{item.num}
                  </span>
                  {item.done ? (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                    </span>
                  ) : active ? (
                    <span className="h-2 w-2 rounded-full bg-[#F75001]" />
                  ) : null}
                </div>
                <p
                  className={`text-[13.5px] font-semibold mt-1.5 ${active
                      ? 'text-[#171717] dark:text-white'
                      : 'text-[#6E6E73] dark:text-[#A1A1A1]'
                    }`}
                >
                  {item.label}
                </p>
              </button>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <section className="bg-white dark:bg-[#171717] border-apple rounded-[24px] p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/6 dark:border-white/7">
            <div>
              <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
                1. Source Resume
              </h2>
              <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] mt-0.5">
                Supported formats: {acceptedExts.join(', ').toUpperCase()} · Max size{' '}
                {formatBytes(maxBytes)}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EBEBEF] dark:bg-[#121212] border-apple rounded-full self-start">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`px-3.5 h-8 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${inputMode === 'upload'
                    ? 'bg-[#F75001] text-white'
                    : 'text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#171717] dark:hover:text-white'
                  }`}
              >
                Upload file
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`px-3.5 h-8 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${inputMode === 'paste'
                    ? 'bg-[#F75001] text-white'
                    : 'text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#171717] dark:hover:text-white'
                  }`}
              >
                Paste text
              </button>
            </div>
          </div>

          {inputMode === 'upload' ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleFileSelected(f);
                }}
                className={`border border-dashed rounded-[20px] p-10 text-center transition-colors ${dragActive
                    ? 'border-[#F75001] bg-[#F75001]/8 dark:bg-[#F75001]/10'
                    : 'border-black/15 dark:border-white/15 bg-[#F5F5F7] dark:bg-[#121212]'
                  }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={acceptedExts.join(',')}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileSelected(f);
                  }}
                />
                {uploading ? (
                  <div className="space-y-2 py-2">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#F75001]" />
                    <p className="text-[14px] font-medium text-[#171717] dark:text-white">
                      Extracting structured text from resume...
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="w-11 h-11 rounded-2xl bg-white dark:bg-[#171717] border-apple flex items-center justify-center mx-auto text-[#F75001]">
                      <Upload className="w-4 h-4" strokeWidth={1.9} />
                    </div>
                    <div>
                      <p className="text-[14px] font-medium text-[#171717] dark:text-white">
                        Drop your resume file here, or browse from disk
                      </p>
                      <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] mt-1">
                        PDF, DOCX, TXT, or Markdown up to {formatBytes(maxBytes)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Browse file
                    </Button>
                  </div>
                )}
              </div>

              {uploadError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-[14px] bg-[#FEECEB] dark:bg-[#FF3B30]/15 text-[#D92D20] dark:text-[#FF5B52] text-[13px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="resume-paste"
                className="text-[13px] font-medium text-[#171717] dark:text-white block"
              >
                Resume plain text
              </label>
              <textarea
                id="resume-paste"
                rows={12}
                value={resumeText}
                onChange={(e) => {
                  setResumeText(e.target.value);
                  if (!resumeFileName) setResumeFileName('pasted-resume.txt');
                }}
                placeholder="Paste your complete resume content here (experience, projects, skills, education)..."
                className="w-full p-4 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[16px] text-[13px] leading-relaxed text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] font-mono-data focus:outline-none"
              />
            </div>
          )}

          {resumeText && (
            <div className="border-apple rounded-[18px] overflow-hidden bg-[#F5F5F7] dark:bg-[#121212]">
              <div className="px-4 py-2.5 border-b border-black/6 dark:border-white/7 flex items-center justify-between text-[12px]">
                <span className="inline-flex items-center gap-2 font-medium text-[#171717] dark:text-white">
                  <FileText className="w-3.5 h-3.5 text-[#F75001]" />
                  <span>{resumeFileName || 'pasted-resume.txt'}</span>
                  {resumeSizeBytes && (
                    <span className="text-[#86868B] dark:text-[#737373] font-mono-data">
                      ({formatBytes(resumeSizeBytes)})
                    </span>
                  )}
                </span>
                <span className="font-mono-data text-emerald-600 dark:text-emerald-400">
                  Extracted · {resumeText.length.toLocaleString()} chars
                </span>
              </div>
              <pre className="p-4 text-[12px] leading-relaxed text-[#6E6E73] dark:text-[#A1A1A1] whitespace-pre-wrap max-h-52 overflow-y-auto bg-white dark:bg-[#171717] font-mono-data">
                {resumeText}
              </pre>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-black/6 dark:border-white/7">
            <span className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
              {resumeValid
                ? 'Resume ready for evidence indexing.'
                : 'Provide at least 50 characters of resume text to continue.'}
            </span>
            <Button disabled={!resumeValid} onClick={() => setStep(2)}>
              <span>Continue to Job Description</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="bg-white dark:bg-[#171717] border-apple rounded-[24px] p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/6 dark:border-white/7">
            <div>
              <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
                2. Target Job Description
              </h2>
              <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] mt-0.5">
                Paste the full role listing including responsibilities and qualifications.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={handlePasteJd}>
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste JD</span>
              </Button>
              {jdText && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setJdText('')}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="target-role"
                className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1] block"
              >
                Target role title (optional — auto-detected from JD)
              </label>
              <input
                id="target-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Staff Platform Engineer"
                className="w-full h-10 px-3.5 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[12px] text-[14px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="target-company"
                className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1] block"
              >
                Target company (optional — auto-detected from JD)
              </label>
              <input
                id="target-company"
                value={targetCompany}
                onChange={(e) => setTargetCompany(e.target.value)}
                placeholder="e.g. Veridian Infrastructure"
                className="w-full h-10 px-3.5 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[12px] text-[14px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="jd-editor"
                className="text-[13px] font-medium text-[#171717] dark:text-white"
              >
                Job description text
              </label>
              <span
                className={`font-mono-data text-[12px] ${jdText.length > maxJdChars
                    ? 'text-[#D92D20] dark:text-[#FF5B52]'
                    : jdValid
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[#6E6E73] dark:text-[#A1A1A1]'
                  }`}
              >
                {jdText.length.toLocaleString()} / {maxJdChars.toLocaleString()} chars (min{' '}
                {minJdChars})
              </span>
            </div>
            <textarea
              id="jd-editor"
              rows={13}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the complete job description, qualifications, and responsibilities..."
              className="w-full p-4 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[16px] text-[14px] leading-relaxed text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-black/6 dark:border-white/7">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Resume</span>
            </Button>
            <Button disabled={!jdValid} onClick={() => setStep(3)}>
              <span>Review &amp; Configure</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </section>
      )}
      {step === 3 && (
        <section className="bg-white dark:bg-[#171717] border-apple rounded-[24px] p-6 md:p-8 space-y-6">
          <div className="pb-4 border-b border-black/6 dark:border-white/7">
            <h2 className="font-runde text-[18px] font-bold tracking-tight text-[#171717] dark:text-white">
              3. Review &amp; Start Analysis
            </h2>
            <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1] mt-0.5">
              Confirm your source inputs and evidence-grounding rules before invoking the seven-stage pipeline.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-[18px] bg-[#F5F5F7] dark:bg-[#121212] border-apple space-y-1.5">
              <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
                Source Resume
              </p>
              <p className="text-[14px] font-semibold text-[#171717] dark:text-white truncate">
                {resumeFileName || 'pasted-resume.txt'}
              </p>
              <p className="font-mono-data text-[12px] text-[#F75001]">
                {resumeText.length.toLocaleString()} characters ready
              </p>
            </div>

            <div className="p-4 rounded-[18px] bg-[#F5F5F7] dark:bg-[#121212] border-apple space-y-1.5">
              <p className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1]">
                Target Job Description
              </p>
              <p className="text-[14px] font-semibold text-[#171717] dark:text-white truncate">
                {targetRole || 'Role auto-detected during Stage 2'}
              </p>
              <p className="font-mono-data text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                {jdText.length.toLocaleString()} characters ·{' '}
                {targetCompany || 'Company auto-detected'}
              </p>
            </div>
          </div>
          <div className="space-y-3">
            <h3 className="text-[14px] font-semibold text-[#171717] dark:text-white">
              Pipeline configuration
            </h3>
            <div className="divide-y divide-black/6 dark:divide-white/7 border-apple rounded-[20px] bg-[#F5F5F7] dark:bg-[#121212] overflow-hidden">
              <div className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-[13px] font-medium text-[#171717] dark:text-white">
                    Redact contact PII prior to AI synthesis
                  </p>
                  <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                    Replaces email addresses, phone numbers, and profile URLs before external model processing.
                  </p>
                </div>
                <LiquidToggle
                  checked={redactPii}
                  onChange={setRedactPii}
                  label="Redact contact PII"
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-[13px] font-medium text-[#171717] dark:text-white">
                    Strict evidence-grounding mode
                  </p>
                  <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                    Prohibits unbacked metrics or tool additions and flags any loosely supported resume claims in the Truthfulness Ledger.
                  </p>
                </div>
                <LiquidToggle
                  checked={strictEvidenceMode}
                  onChange={setStrictEvidenceMode}
                  label="Strict evidence-grounding mode"
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-[13px] font-medium text-[#171717] dark:text-white">
                    Generate interview preparation, battlecard, and learning roadmap
                  </p>
                  <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                    Executes all seven stages so your tailored resume, battlecard, and mock interview context are immediately ready.
                  </p>
                </div>
                <LiquidToggle
                  checked={includeMockPrep}
                  onChange={setIncludeMockPrep}
                  label="Generate interview prep and roadmap"
                />
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-[18px] bg-[#F5F5F7] dark:bg-[#121212] border-apple text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
            <Shield className="w-4 h-4 text-[#F75001] shrink-0 mt-0.5" strokeWidth={1.8} />
            <p className="leading-relaxed">
              <span className="font-medium text-[#171717] dark:text-white">Privacy notice:</span>{' '}
              Your project is stored inside your isolated local-first workspace. Redacted excerpts
              are processed server-side via{' '}
              {contract?.aiProvider || 'the configured AI inference API'} with stateless requests
              (no server prompt retention). You can export or permanently erase this workspace at any
              time.
            </p>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-black/6 dark:border-white/7">
            <Button variant="secondary" onClick={() => setStep(2)}>
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Job Description</span>
            </Button>
            <Button
              size="lg"
              loading={createProject.isPending}
              disabled={!resumeValid || !jdValid}
              onClick={handleStartAnalysis}
            >
              <span>Start 7-stage analysis</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}