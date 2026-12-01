/** 将后端会诊事件和最终报告适配为页面数据。 */
import type {
  AgentKey,
  AgentTurn,
  ConsultConclusion,
  ConsultRequest,
  ConsultSession,
  PestKey,
  RiskLevel,
} from '@/types/domain';
import { PEST_META, PEST_ORDER } from '@/utils/constants';

type Any = Record<string, any>;

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function list(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
}

function dig(source: unknown, ...path: string[]): any {
  let cur: any = source;
  for (const key of path) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[key];
  }
  return cur;
}

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items.map((s) => s.trim()).filter(Boolean)));
}

function parseConfidence(value: unknown): number | null {
  const text = typeof value === 'string' ? value.trim() : '';
  const numeric = typeof value === 'number' ? value : /^\d+(?:\.\d+)?%?$/.test(text) ? Number.parseFloat(text) : NaN;
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) return null;
  return numeric > 1 || text.endsWith('%') ? numeric / 100 : numeric;
}

/** 病名 → 前端 8 类标识；匹配不上（如后端仍返回草莓类名）归为 multi */
export function matchPestKey(name: unknown): PestKey | 'multi' {
  const s = str(name);
  if (!s) return 'multi';
  const ranked = [...PEST_ORDER].sort(
    (a, b) => PEST_META[b].name.length - PEST_META[a].name.length,
  );
  for (const key of ranked) {
    const meta = PEST_META[key];
    if (s.includes(meta.name) || s.includes(meta.shortName)) return key;
  }
  return 'multi';
}

function riskLevelFromSeverity(v: unknown): RiskLevel {
  const s = str(v);
  if (/严重|critical/.test(s)) return 'critical';
  if (/偏重|重|high/.test(s)) return 'high';
  if (/轻微|轻|low/.test(s)) return 'low';
  return 'medium';
}

/** 按二级标题切分后端 Markdown 报告 */
function splitMarkdownSections(md: string): { heading: string; body: string }[] {
  if (!md.trim()) return [];
  const sections: { heading: string; body: string }[] = [];
  let current: { heading: string; body: string } | null = null;
  for (const line of md.split(/\r?\n/)) {
    const h2 = line.match(/^##\s+(.*)$/);
    if (h2) {
      if (current) sections.push(current);
      current = { heading: h2[1].trim(), body: '' };
    } else if (/^#\s+/.test(line)) {
      continue; // 顶级标题作为报告题头，跳过
    } else if (current) {
      current.body += (current.body ? '\n' : '') + line;
    }
  }
  if (current) sections.push(current);
  const cleaned = sections
    .map((s) => ({ heading: s.heading, body: s.body.trim() }))
    .filter((s) => s.heading && s.body);
  if (cleaned.length > 0) return cleaned;
  const body = md.trim();
  return body ? [{ heading: '会诊报告', body }] : [];
}

const BACKEND_AGENTS: Record<string, AgentKey> = {
  diagnosis_evidence_officer: 'pest_evidence_officer',
  differential_officer: 'differential_officer',
  berry_qa_expert: 'plant_protection_expert',
  cultivation_management_officer: 'field_management_officer',
};

export function mapConsultTurn(payload: unknown, round: number): AgentTurn | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = payload as Any;
  const agent = BACKEND_AGENTS[str(data.agent_name)];
  if (!agent) return null;

  const candidates = Array.isArray(data.top_k_causes) ? data.top_k_causes : [];
  const fields = [
    { label: '候选病因', items: candidates.map((item: Any) => [str(item?.name), str(item?.why_like)].filter(Boolean).join('：')).filter(Boolean) },
    { label: '支持证据', items: list(data.supporting_evidence) },
    { label: '鉴别与反证', items: list(data.counter_evidence) },
    { label: '处置建议', items: list(data.actions) },
    { label: '风险提示', items: list(data.risks) },
    { label: '复查与补证', items: list(data.questions_to_ask) },
  ].filter(({ items }) => items.length > 0);

  return {
    agent,
    round,
    fields,
    citations: list(data.citations),
    latencyMs: typeof data.meta?.latency_ms === 'number' ? data.meta.latency_ms : null,
    usedFallback: data.meta?.used_fallback === true,
  };
}

export function mapRunResponseToSession(
  data: { run_id?: string; final?: Any; reports?: Any; execution_meta?: Any },
  req: ConsultRequest,
  turns: AgentTurn[],
): ConsultSession {
  const f = (data.final ?? {}) as Any;
  const packet = (f.report_packet ?? {}) as Any;
  const top = (f.top_diagnosis ?? packet.final_diagnosis ?? {}) as Any;
  const caseSummary = (packet.case_summary ?? dig(f, 'decision_packet', 'case_summary') ?? {}) as Any;
  const actionPlan = (packet.action_plan ?? {}) as Any;
  const safety = (packet.safety_and_followup ?? {}) as Any;
  const reports = (f.reports ?? data.reports ?? {}) as Any;
  const severity = (f.severity_risk ?? {}) as Any;

  const diagnosisName =
    str(top.name) || str(dig(packet, 'report_context', 'primary_diagnosis'));
  const confidenceText = top.confidence ?? dig(packet, 'report_context', 'confidence_label');
  const symptoms = dedupe([...list(caseSummary.observed_symptoms), ...list(f.symptom_summary)]);
  const basis = dedupe(list(dig(packet, 'diagnosis_basis', 'image_specific_basis')));
  const actions = dedupe([...list(actionPlan.actions), ...list(f.actions)]);
  const timeline = (Array.isArray(actionPlan.timeline) ? actionPlan.timeline : []) as Any[];
  const monitoring = dedupe([...list(actionPlan.monitoring_plan), ...list(f.monitoring_plan)]);
  const missingEvidence = dedupe([
    ...list(dig(packet, 'evidence_board', 'missing_evidence')),
    ...(Array.isArray(f.evidence_board) ? list((f.evidence_board[0] ?? {}).missing) : []),
  ]);
  const followups = dedupe([
    ...list(safety.required_followups),
    ...list(f.evidence_to_collect),
  ]);

  const judgment =
    str(dig(packet, 'final_diagnosis', 'diagnosis_statement')) ||
    str(dig(packet, 'report_context', 'diagnosis_statement')) ||
    str(f.confidence_statement) ||
    (diagnosisName ? `多专家会诊首位判断为「${diagnosisName}」。` : '会诊完成，详见报告。');

  const conclusion: ConsultConclusion = {
    diagnosis: matchPestKey(diagnosisName),
    confidence: parseConfidence(confidenceText),
    confidenceLabel: str(confidenceText) || undefined,
    diagnosisLabel: diagnosisName || undefined,
    riskLevel: riskLevelFromSeverity(severity.level ?? str(timeline[0]?.risk_level)),
    judgment,
    evidence: dedupe([...basis, ...symptoms.map((s) => `可见征象：${s}`)]).slice(0, 5),
    measures: actions.slice(0, 5),
    fieldAdvice: dedupe([...monitoring, ...followups]).slice(0, 4),
    observations: dedupe([...list(f.evidence_to_collect), ...missingEvidence]).slice(0, 4),
  };

  const reportMarkdown = str(reports.multi_agent_markdown);

  return {
    id: str(data.run_id) || `S${Date.now().toString().slice(-8)}`,
    createdAt: new Date().toISOString(),
    plotId: req.plotId,
    detectionId: req.detectionId ?? '',
    complaint: req.complaint,
    useKnowledgeBase: req.useKnowledgeBase,
    useCaseLibrary: req.useCaseLibrary,
    turns,
    conclusion,
    report: splitMarkdownSections(reportMarkdown),
    reportMarkdown,
    usedFallback: data.execution_meta?.fallback_used === true ||
      f.execution_meta?.fallback_used === true ||
      reports.multi_agent_meta?.used_fallback === true ||
      turns.some((item) => item.usedFallback),
    kbHits: [],
    similarCases: [],
  };
}
