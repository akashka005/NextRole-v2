import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowUpRight,
  GitBranch,
  Maximize2,
  Minus,
  Plus,
  Search,
  Table as TableIcon,
} from 'lucide-react';
import { useProjectQuery } from '../../hooks/useQueries';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  StatusText,
  type SemanticTone,
} from '../../components/ui/Primitives';
import { GooeyNav } from '../../components/rareui';
import type { ClaimVerificationState, EvidenceClassification } from '../../types/domain';

function classificationInfo(cls: EvidenceClassification): {
  tone: SemanticTone;
  label: string;
} {
  switch (cls) {
    case 'direct_match':
      return { tone: 'success', label: 'Direct match' };
    case 'equivalent_match':
      return { tone: 'info', label: 'Equivalent match' };
    case 'partial_match':
      return { tone: 'warning', label: 'Partial match' };
    case 'missing_evidence':
      return { tone: 'error', label: 'Missing evidence' };
    default:
      return { tone: 'neutral', label: 'Uncertain match' };
  }
}

function claimTone(state: ClaimVerificationState): { tone: SemanticTone; label: string } {
  switch (state) {
    case 'verified':
      return { tone: 'success', label: 'Verified' };
    case 'accepted':
      return { tone: 'success', label: 'Accepted' };
    case 'partially_supported':
      return { tone: 'warning', label: 'Partially supported' };
    case 'user_edited':
      return { tone: 'info', label: 'User edited' };
    case 'unsupported':
      return { tone: 'error', label: 'Unsupported' };
    case 'rejected':
      return { tone: 'neutral', label: 'Rejected' };
  }
}

export function EvidenceIntelligencePage() {
  const { id } = useParams();
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(id);

  const [filter, setFilter] = useState<'all' | EvidenceClassification>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });

  const requirements = project?.requirements ?? [];
  const matches = project?.evidenceMatches ?? [];
  const excerpts = project?.resumeExcerpts ?? [];
  const allClaims = useMemo(
    () => project?.resumeStudio?.sections.flatMap((s) => s.claims) ?? [],
    [project?.resumeStudio]
  );

  const matchByReq = useMemo(
    () => new Map(matches.map((m) => [m.requirementId, m])),
    [matches]
  );
  const excerptById = useMemo(
    () => new Map(excerpts.map((e) => [e.id, e])),
    [excerpts]
  );

  const filteredRequirements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requirements.filter((req) => {
      const m = matchByReq.get(req.id);
      if (filter !== 'all' && m?.classification !== filter) return false;
      if (!q) return true;
      return (
        req.title.toLowerCase().includes(q) ||
        req.jdExcerpt.toLowerCase().includes(q) ||
        req.category.toLowerCase().includes(q)
      );
    });
  }, [requirements, matchByReq, filter, search]);

  const activeReqId = selectedReqId || filteredRequirements[0]?.id || requirements[0]?.id || null;
  const activeReq = requirements.find((r) => r.id === activeReqId) || null;
  const activeMatch = activeReqId ? matchByReq.get(activeReqId) || null : null;

  const activeExcerpts = useMemo(() => {
    if (!activeMatch) return [];
    return activeMatch.supportingExcerptIds
      .map((eid) => excerptById.get(eid))
      .filter(Boolean) as typeof excerpts;
  }, [activeMatch, excerptById]);

  const activeRelatedClaims = useMemo(() => {
    if (!activeReqId) return [];
    const excerptSet = new Set(activeMatch?.supportingExcerptIds ?? []);
    return allClaims.filter(
      (c) =>
        c.requirementIds.includes(activeReqId) ||
        c.sourceExcerptIds.some((eid) => excerptSet.has(eid))
    );
  }, [activeReqId, activeMatch, allClaims]);
  const graphLayout = useMemo(() => {
    const visibleReqs = filteredRequirements.slice(0, 10);
    const reqNodes = visibleReqs.map((r, i) => ({
      id: r.id,
      label: r.title,
      sub: matchByReq.get(r.id)?.classification.replace('_', ' ') || 'unmapped',
      x: 24,
      y: 28 + i * 74,
      w: 220,
      h: 56,
    }));

    const referencedExcerptIds = new Set<string>();
    for (const r of visibleReqs) {
      const m = matchByReq.get(r.id);
      m?.supportingExcerptIds.forEach((eid) => referencedExcerptIds.add(eid));
    }
    const visibleExcerpts = excerpts
      .filter((e) => referencedExcerptIds.has(e.id) || referencedExcerptIds.size === 0)
      .slice(0, 10);

    const exNodes = visibleExcerpts.map((e, i) => ({
      id: e.id,
      label: `${e.id} · ${e.section}`,
      sub: e.text.slice(0, 44) + (e.text.length > 44 ? '…' : ''),
      x: 310,
      y: 28 + i * 74,
      w: 230,
      h: 56,
    }));

    const visibleClaims = allClaims.slice(0, 10);
    const claimNodes = visibleClaims.map((c, i) => ({
      id: c.id,
      label: c.tailoredText.slice(0, 42) + (c.tailoredText.length > 42 ? '…' : ''),
      sub: c.verificationState.replace('_', ' '),
      x: 606,
      y: 28 + i * 74,
      w: 224,
      h: 56,
    }));

    const exMap = new Map(exNodes.map((n) => [n.id, n]));
    const reqMap = new Map(reqNodes.map((n) => [n.id, n]));
    const claimMap = new Map(claimNodes.map((n) => [n.id, n]));

    const edges: Array<{
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      highlighted: boolean;
    }> = [];

    const activeExIds = new Set(activeMatch?.supportingExcerptIds ?? []);

    for (const r of visibleReqs) {
      const rNode = reqMap.get(r.id);
      const m = matchByReq.get(r.id);
      if (!rNode || !m) continue;
      for (const eid of m.supportingExcerptIds) {
        const eNode = exMap.get(eid);
        if (!eNode) continue;
        edges.push({
          id: `re_${r.id}_${eid}`,
          x1: rNode.x + rNode.w,
          y1: rNode.y + rNode.h / 2,
          x2: eNode.x,
          y2: eNode.y + eNode.h / 2,
          highlighted: r.id === activeReqId,
        });
      }
    }

    for (const c of visibleClaims) {
      const cNode = claimMap.get(c.id);
      if (!cNode) continue;
      for (const eid of c.sourceExcerptIds) {
        const eNode = exMap.get(eid);
        if (!eNode) continue;
        edges.push({
          id: `ec_${eid}_${c.id}`,
          x1: eNode.x + eNode.w,
          y1: eNode.y + eNode.h / 2,
          x2: cNode.x,
          y2: cNode.y + cNode.h / 2,
          highlighted: activeExIds.has(eid),
        });
      }
    }

    const maxRows = Math.max(reqNodes.length, exNodes.length, claimNodes.length, 4);
    const height = Math.max(420, 48 + maxRows * 74);

    return { reqNodes, exNodes, claimNodes, edges, height, activeExIds };
  }, [filteredRequirements, excerpts, allClaims, matchByReq, activeReqId, activeMatch]);

  if (isLoading) return <PageSkeleton rows={6} />;
  if (isError || !project) {
    return (
      <ErrorState
        message={error?.message || 'Unable to load Evidence Intelligence.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (requirements.length === 0 || matches.length === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title="Evidence graph awaiting analysis"
        description="Once Stage 3 completes, every job requirement will map directly to anchored source resume excerpts and generated claims here."
        action={
          <Link to={`/projects/${project.id}`}>
            <Button>Return to execution timeline</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Evidence Intelligence"
        title="Provenance Graph & Truthfulness Ledger"
        editorialTitle
        description="Trace every job requirement to verbatim resume excerpts and verify how downstream resume claims are grounded."
        actions={
          <GooeyNav
            size="sm"
            value={viewMode}
            onChange={setViewMode}
            items={[
              { value: 'graph', label: 'Evidence Graph', icon: GitBranch },
              { value: 'table', label: 'Accessible Table', icon: TableIcon },
            ]}
          />
        }
      />
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-3 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] overflow-hidden">
          <div className="p-4 border-b border-black/6 dark:border-white/7 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#86868B] dark:text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search requirements..."
                aria-label="Search job requirements"
                className="w-full h-9 pl-8.5 pr-3 bg-white dark:bg-[#171717] border-apple rounded-full text-[12px] text-[#171717] dark:text-white placeholder:text-[#86868B] dark:placeholder:text-[#737373] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by evidence classification"
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'all' | EvidenceClassification)}
              className="w-full h-9 px-3 bg-white dark:bg-[#171717] border-apple rounded-[12px] text-[12px] text-[#171717] dark:text-white focus:outline-none"
            >
              <option value="all">All classifications ({requirements.length})</option>
              <option value="direct_match">Direct match</option>
              <option value="equivalent_match">Equivalent match</option>
              <option value="partial_match">Partial match</option>
              <option value="missing_evidence">Missing evidence</option>
              <option value="uncertain_match">Uncertain match</option>
            </select>
          </div>

          <ul className="divide-y divide-black/6 dark:divide-white/7 max-h-[540px] overflow-y-auto">
            {filteredRequirements.map((req) => {
              const m = matchByReq.get(req.id);
              const cls = classificationInfo(m?.classification ?? 'missing_evidence');
              const selected = req.id === activeReqId;
              return (
                <li key={req.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedReqId(req.id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${selected
                        ? 'bg-white dark:bg-[#171717] border-l-2 border-l-[#F75001]'
                        : 'hover:bg-white/60 dark:hover:bg-[#171717]/60'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`font-mono-data text-[11px] ${selected ? 'text-[#F75001]' : 'text-[#86868B] dark:text-[#737373]'
                          }`}
                      >
                        {req.id}
                      </span>
                      <StatusText tone={cls.tone} label={cls.label} showIcon={false} />
                    </div>
                    <p className="text-[13px] font-medium text-[#171717] dark:text-white leading-snug">
                      {req.title}
                    </p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A1] mt-1">
                      {req.priority === 'must_have' ? 'Must-have' : 'Preferred'} · {req.category}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="xl:col-span-5 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] overflow-hidden">
          {viewMode === 'graph' ? (
            <>
              <div className="px-4 py-3 border-b border-black/6 dark:border-white/7 flex items-center justify-between gap-2 bg-white/70 dark:bg-[#171717]/80">
                <div className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] flex items-center gap-3">
                  <span className="font-semibold text-[#171717] dark:text-white">Evidence Map</span>
                  <span className="hidden sm:inline">
                    Requirements → Source Excerpts → Tailored Claims
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                    className="p-1.5 rounded-full hover:bg-[#EBEBEF] dark:hover:bg-[#262626] text-[#171717] dark:text-white cursor-pointer transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono-data text-[11px] text-[#6E6E73] dark:text-[#A1A1A1] w-10 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
                    className="p-1.5 rounded-full hover:bg-[#EBEBEF] dark:hover:bg-[#262626] text-[#171717] dark:text-white cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Reset zoom and pan"
                    onClick={() => {
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    className="p-1.5 rounded-full hover:bg-[#EBEBEF] dark:hover:bg-[#262626] text-[#6E6E73] dark:text-[#A1A1A1] cursor-pointer transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div
                className="relative h-[540px] overflow-hidden rare-dot-canvas bg-[#F5F5F7] dark:bg-[#0A0A0A] select-none cursor-grab active:cursor-grabbing"
                onMouseDown={(e) => {
                  setDragging(true);
                  setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
                }}
                onMouseMove={(e) => {
                  if (!dragging) return;
                  setPan({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
                }}
                onMouseUp={() => setDragging(false)}
                onMouseLeave={() => setDragging(false)}
              >
                <svg
                  width="100%"
                  height="100%"
                  viewBox={`0 0 860 ${graphLayout.height}`}
                  role="img"
                  aria-label="Interactive evidence relationship graph connecting job requirements, resume excerpts, and tailored claims"
                >
                  <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                    <text
                      x="24"
                      y="16"
                      fontSize="11"
                      fontWeight="600"
                      className="fill-[#86868B] dark:fill-[#737373]"
                    >
                      JOB REQUIREMENTS
                    </text>
                    <text
                      x="310"
                      y="16"
                      fontSize="11"
                      fontWeight="600"
                      className="fill-[#86868B] dark:fill-[#737373]"
                    >
                      RESUME EXCERPTS
                    </text>
                    <text
                      x="606"
                      y="16"
                      fontSize="11"
                      fontWeight="600"
                      className="fill-[#86868B] dark:fill-[#737373]"
                    >
                      TAILORED CLAIMS
                    </text>
                    {graphLayout.edges.map((e) => {
                      const midX = (e.x1 + e.x2) / 2;
                      const d = `M ${e.x1} ${e.y1} C ${midX} ${e.y1}, ${midX} ${e.y2}, ${e.x2} ${e.y2}`;
                      return (
                        <path
                          key={e.id}
                          d={d}
                          fill="none"
                          className={
                            e.highlighted
                              ? 'stroke-[#F75001]'
                              : 'stroke-black/15 dark:stroke-white/15'
                          }
                          strokeWidth={e.highlighted ? 2.2 : 1.1}
                          opacity={e.highlighted ? 1 : 0.65}
                        />
                      );
                    })}
                    {graphLayout.reqNodes.map((n) => {
                      const isSel = n.id === activeReqId;
                      return (
                        <g
                          key={n.id}
                          onClick={() => setSelectedReqId(n.id)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.w}
                            height={n.h}
                            rx={14}
                            className={
                              isSel
                                ? 'fill-[#F75001] stroke-[#F75001]'
                                : 'fill-white dark:fill-[#171717] stroke-black/10 dark:stroke-white/10'
                            }
                            strokeWidth={isSel ? 1.8 : 1}
                          />
                          <text
                            x={n.x + 12}
                            y={n.y + 23}
                            fontSize="12"
                            fontWeight="600"
                            className={
                              isSel ? 'fill-white' : 'fill-[#171717] dark:fill-white'
                            }
                          >
                            {n.label.slice(0, 28)}
                            {n.label.length > 28 ? '…' : ''}
                          </text>
                          <text
                            x={n.x + 12}
                            y={n.y + 42}
                            fontSize="10.5"
                            className={
                              isSel
                                ? 'fill-white/80'
                                : 'fill-[#6E6E73] dark:fill-[#A1A1A1]'
                            }
                          >
                            {n.id} · {n.sub}
                          </text>
                        </g>
                      );
                    })}
                    {graphLayout.exNodes.map((n) => {
                      const linked = graphLayout.activeExIds.has(n.id);
                      return (
                        <g key={n.id}>
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.w}
                            height={n.h}
                            rx={14}
                            className={
                              linked
                                ? 'fill-emerald-500/12 dark:fill-emerald-400/12 stroke-emerald-600 dark:stroke-emerald-400'
                                : 'fill-white dark:fill-[#171717] stroke-black/10 dark:stroke-white/10'
                            }
                            strokeWidth={linked ? 1.5 : 1}
                          />
                          <text
                            x={n.x + 12}
                            y={n.y + 22}
                            fontSize="11.5"
                            fontWeight="600"
                            className={
                              linked
                                ? 'fill-emerald-700 dark:fill-emerald-300'
                                : 'fill-[#171717] dark:fill-white'
                            }
                          >
                            {n.label.slice(0, 30)}
                          </text>
                          <text
                            x={n.x + 12}
                            y={n.y + 41}
                            fontSize="10.5"
                            className="fill-[#6E6E73] dark:fill-[#A1A1A1]"
                          >
                            {n.sub.slice(0, 32)}
                          </text>
                        </g>
                      );
                    })}
                    {graphLayout.claimNodes.map((n) => {
                      const claim = allClaims.find((c) => c.id === n.id);
                      const linked = Boolean(
                        claim?.sourceExcerptIds.some((eid) => graphLayout.activeExIds.has(eid))
                      );
                      return (
                        <g key={n.id}>
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.w}
                            height={n.h}
                            rx={14}
                            className={
                              linked
                                ? 'fill-[#F75001]/10 stroke-[#F75001]'
                                : 'fill-white dark:fill-[#171717] stroke-black/10 dark:stroke-white/10'
                            }
                            strokeWidth={linked ? 1.5 : 1}
                          />
                          <text
                            x={n.x + 12}
                            y={n.y + 22}
                            fontSize="11.5"
                            fontWeight="500"
                            className="fill-[#171717] dark:fill-white"
                          >
                            {n.label.slice(0, 29)}
                          </text>
                          <text
                            x={n.x + 12}
                            y={n.y + 41}
                            fontSize="10.5"
                            className="fill-[#6E6E73] dark:fill-[#A1A1A1]"
                          >
                            {n.sub}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
            </>
          ) : (
            <div className="overflow-x-auto max-h-[590px] bg-white dark:bg-[#171717]">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-black/6 dark:border-white/7 text-[#86868B] dark:text-[#737373] bg-[#F5F5F7] dark:bg-[#121212]">
                    <th className="py-3 px-4">Requirement</th>
                    <th className="py-3 px-3">Classification</th>
                    <th className="py-3 px-3">Supporting Excerpts</th>
                    <th className="py-3 px-3 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6 dark:divide-white/7">
                  {filteredRequirements.map((req) => {
                    const m = matchByReq.get(req.id);
                    const cls = classificationInfo(m?.classification ?? 'missing_evidence');
                    return (
                      <tr
                        key={req.id}
                        onClick={() => setSelectedReqId(req.id)}
                        className={`cursor-pointer transition-colors ${req.id === activeReqId
                            ? 'bg-[#F75001]/10'
                            : 'hover:bg-[#F5F5F7] dark:hover:bg-[#262626]/60'
                          }`}
                      >
                        <td className="py-3 px-4 font-medium text-[#171717] dark:text-white">
                          {req.title}
                        </td>
                        <td className="py-3 px-3">
                          <StatusText tone={cls.tone} label={cls.label} showIcon={false} />
                        </td>
                        <td className="py-3 px-3 font-mono-data text-[#6E6E73] dark:text-[#A1A1A1]">
                          {m?.supportingExcerptIds.join(', ') || 'None'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-data text-[#171717] dark:text-white">
                          {m ? `${Math.round(m.confidence * 100)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="xl:col-span-4 bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[24px] p-5 space-y-5">
          {activeReq && activeMatch ? (
            <>
              <div className="space-y-2 pb-4 border-b border-black/6 dark:border-white/7">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11px] text-[#F75001]">
                    {activeReq.id} · {activeReq.category}
                  </span>
                  <StatusText
                    tone={classificationInfo(activeMatch.classification).tone}
                    label={classificationInfo(activeMatch.classification).label}
                    subtleSurface
                  />
                </div>
                <h2 className="font-runde text-[16px] font-bold tracking-tight text-[#171717] dark:text-white">
                  {activeReq.title}
                </h2>
                <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1] italic">
                  “{activeReq.jdExcerpt}”
                </p>
                <p className="text-[13px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed pt-1">
                  {activeMatch.rationale}
                </p>
                <p className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                  Assessment confidence:{' '}
                  <span className="text-[#F75001] font-semibold">
                    {Math.round(activeMatch.confidence * 100)}%
                  </span>
                </p>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-[13px] font-semibold text-[#171717] dark:text-white">
                  Original resume evidence ({activeExcerpts.length})
                </h3>
                {activeExcerpts.length === 0 ? (
                  <p className="text-[12px] text-[#D92D20] dark:text-[#FF5B52] bg-[#FEECEB] dark:bg-[#FF3B30]/15 p-3.5 rounded-[14px]">
                    {activeMatch.gapNote ||
                      'No verbatim resume excerpt directly substantiates this requirement.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeExcerpts.map((ex) => (
                      <div
                        key={ex.id}
                        className="p-3.5 rounded-[16px] bg-white dark:bg-[#171717] border-apple space-y-1"
                      >
                        <p className="font-mono-data text-[11px] text-[#F75001]">
                          {ex.id} · {ex.section} · {ex.location}
                        </p>
                        <p className="text-[12px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                          {ex.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2.5 pt-3 border-t border-black/6 dark:border-white/7">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-[#171717] dark:text-white">
                    Related generated claims ({activeRelatedClaims.length})
                  </h3>
                  <Link
                    to={`/projects/${project.id}/resume`}
                    className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A1] hover:text-[#F75001] inline-flex items-center gap-1 transition-colors"
                  >
                    <span>Review in Studio</span>
                    <ArrowUpRight className="w-3 h-3 text-[#F75001]" />
                  </Link>
                </div>
                {activeRelatedClaims.length === 0 ? (
                  <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                    No tailored claims are linked to this requirement yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeRelatedClaims.map((claim) => {
                      const ct = claimTone(claim.verificationState);
                      return (
                        <div
                          key={claim.id}
                          className="p-3.5 rounded-[16px] bg-white dark:bg-[#171717] border-apple space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-data text-[11px] text-[#86868B] dark:text-[#737373]">
                              {claim.id}
                            </span>
                            <StatusText
                              tone={ct.tone}
                              label={ct.label}
                              showIcon={false}
                              subtleSurface
                            />
                          </div>
                          <p className="text-[12px] text-[#171717] dark:text-[#E5E5E5] leading-relaxed">
                            {claim.verificationState === 'user_edited' && claim.userEditedText
                              ? claim.userEditedText
                              : claim.tailoredText}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-[13px] text-[#6E6E73] dark:text-[#A1A1A1]">
              Select a requirement from the list or evidence graph to inspect provenance details.
            </p>
          )}
        </aside>
      </div>
      {allClaims.length > 0 && (
        <section className="bg-[#F5F5F7] dark:bg-[#121212] border-apple rounded-[28px] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-black/6 dark:border-white/7">
            <div>
              <h2 className="font-runde text-[17px] font-bold tracking-tight text-[#171717] dark:text-white">
                Truthfulness Ledger
              </h2>
              <p className="text-[12px] text-[#6E6E73] dark:text-[#A1A1A1]">
                A source citation alone does not guarantee verification. Every generated claim below displays its independent audit state or user decision.
              </p>
            </div>
            <Link to={`/projects/${project.id}/resume`}>
              <Button variant="secondary" size="sm">
                Edit &amp; review claims
              </Button>
            </Link>
          </div>

          <div className="overflow-x-auto rounded-[20px] bg-white dark:bg-[#171717] border-apple">
            <table className="w-full text-left border-collapse text-[12px] min-w-[700px]">
              <thead>
                <tr className="border-b border-black/6 dark:border-white/7 text-[11px] uppercase tracking-[0.06em] text-[#86868B] dark:text-[#737373]">
                  <th className="py-3 px-4">Claim ID</th>
                  <th className="py-3 px-3">Claim Wording</th>
                  <th className="py-3 px-3">Sources</th>
                  <th className="py-3 px-3">Ledger State</th>
                  <th className="py-3 px-4">Audit / Provenance Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6 dark:divide-white/7">
                {allClaims.map((c) => {
                  const ct = claimTone(c.verificationState);
                  return (
                    <tr
                      key={c.id}
                      className="align-top hover:bg-[#F5F5F7]/70 dark:hover:bg-[#262626]/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-data text-[#F75001] whitespace-nowrap">
                        {c.id}
                      </td>
                      <td className="py-3 px-3 text-[#171717] dark:text-white max-w-md">
                        {c.verificationState === 'user_edited' && c.userEditedText
                          ? c.userEditedText
                          : c.tailoredText}
                      </td>
                      <td className="py-3 px-3 font-mono-data text-[#6E6E73] dark:text-[#A1A1A1] whitespace-nowrap">
                        {c.sourceExcerptIds.length > 0 ? c.sourceExcerptIds.join(', ') : 'None'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusText tone={ct.tone} label={ct.label} subtleSurface />
                      </td>
                      <td className="py-3 px-4 text-[#6E6E73] dark:text-[#A1A1A1] max-w-xs">
                        {c.verificationNote}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}