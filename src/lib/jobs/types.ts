import type { CompanySector } from "@/lib/jobs/company-sector";
export type JobSource =
  | "LinkedIn"
  | "Remotive"
  | "RemoteOK"
  | "Arbeitnow"
  | "Jobicy"
  | "Gupy"
  | "Site da empresa";

export type Workplace = "remote" | "onsite" | "unknown";

export type UnifiedJob = {
  id: string;
  source: JobSource;
  title: string;
  company: string;
  url: string;
  location: string;
  tags: string[];
  publishedAt: string;
  description?: string;
  workplace?: Workplace;
  isNew?: boolean;
};

export type ScoredJob = UnifiedJob & {
  /** Encaixe com o seu perfil (0–100): nível, cargo, skills e local. */
  score: number;
  /** Ordem na lista: encaixe + vaga nova + site da empresa + empresa acompanhada. */
  rank: number;
  reasons: string[];
  workplace: Workplace;
  ageDays: number | null;
  isNew: boolean;
  /** Setor da empresa, quando dá para saber pelo nome. */
  sector: CompanySector;
  /** Empresa da sua lista "Empresas que você acompanha". */
  watched: boolean;
};

export function jobMatchesSearch(job: UnifiedJob, search: string): boolean {
  const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const blob =
    `${job.title} ${job.company} ${job.location} ${job.tags.join(" ")} ${job.description ?? ""}`.toLowerCase();
  return terms.every((t) => blob.includes(t));
}
