import type { JobProfile } from "@/types/job-hunt";
import { isTechProfile } from "@/lib/profile";
import type { ScoredJob, UnifiedJob } from "@/lib/jobs/types";
import { sectorForJob } from "@/lib/jobs/company-sector";
import {
  WEAK_SKILLS,
  coreWords,
  hasTerm,
  normalizeText,
  splitList,
} from "@/lib/jobs/profile-search-terms";

const INTERNSHIP_RE =
  /\b(estagio|estagiario|estagiaria|internship|intern|apprentice|aprendiz|pasantia)\b/;

export function isInternshipJob(job: UnifiedJob): boolean {
  return INTERNSHIP_RE.test(normalizeText(`${job.title} ${job.tags.join(" ")}`));
}

const SENIOR_RE =
  /\b(senior|staff|principal|director|diretor|diretora|head of|lead|leader|lider|tech lead|chapter lead|sr\.?|coordenador|coordenadora|coordenacao|coordinator|supervisor|supervisora|gerente|manager|5\+? ?years|7\+? ?years|10\+? ?years)\b/;

/** Em TI, "arquiteto" é cargo sênior; em outras áreas é a própria profissão. */
const TECH_SENIOR_RE = /\b(arquiteto|arquiteta|architect)\b/;

function isSeniorTitle(title: string, tech: boolean): boolean {
  return SENIOR_RE.test(title) || (tech && TECH_SENIOR_RE.test(title));
}

/** Nível intermediário: só entra se o perfil aceitar pleno ou se o título também disser júnior. */
const MID_LEVEL_RE = /\b(pleno|pl(?! sql)|mid level|mid|intermediate|especialista|specialist|iii|iv)\b/;

const JUNIOR_RE =
  /\b(junior|jr\.?|trainee|entry level|graduate|inicio de carreira|primeiro emprego|0 ?a? ?2 anos|ate 2 anos|ate 3 anos)\b/;

const DEV_TITLE_RE =
  /\b(desenvolvedor|desenvolvedora|developer|dev|software|full stack|front end|back end|programador|programadora|engenheiro de software|engenheira de software|analista de sistemas|analista desenvolvedor|power platform|power apps|rpa|mobile)\b/;

/** Só para perfis de TI: áreas que usam palavras de dev ("desenvolvimento", "suporte") mas não são dev. */
const NON_DEV_RE =
  /\b(desenvolvimento de (mercado|produto|negocios|novos negocios|pessoas|talentos)|desenvolvimento (organizacional|humano|comercial)|analista fiscal|\[modelo\]|vagas? testes?|account executive|sales development|business development|recruiter|recrutador|customer support|customer success|marketing manager|paid media|key account|clinical data|transport planner|quality associate|quantitative trader|programador(a)? (de )?(pcp|producao|cargas?|manutencao|cnc|corte|linha|transporte|logistica|materiais|compras|frota|torno|usinagem))\b/;

/**
 * Tecnologias que, no título, dizem que a vaga é de outra stack. Se não estão nas suas skills,
 * a vaga perde encaixe ("Desenvolvedor Delphi" não é para quem lista React/Node).
 * Chave = como aparece no título (normalizado); valor = nome mostrado.
 */
const STACK_IN_TITLE: [RegExp, string][] = [
  [/\bjava\b(?!\s*script)/, "Java"],
  [/\.net\b|\bdotnet\b|\bc#/, ".NET"],
  [/\bdelphi\b/, "Delphi"],
  [/\boracle forms\b/, "Oracle Forms"],
  [/\bphp\b|\blaravel\b/, "PHP"],
  [/\bpython\b/, "Python"],
  [/\bruby\b|\brails\b/, "Ruby"],
  [/\bgolang\b|\bgo developer\b/, "Go"],
  [/\bangular\b/, "Angular"],
  [/\bvue\b/, "Vue"],
  [/\b(ios|swift)\b/, "iOS"],
  [/\b(android|kotlin)\b/, "Android"],
  [/\bflutter\b/, "Flutter"],
  [/\breact native\b/, "React Native"],
  [/\b(abap|sap)\b/, "SAP"],
  [/\bservicenow\b/, "ServiceNow"],
  [/\bsalesforce\b/, "Salesforce"],
  [/\bsharepoint\b/, "SharePoint"],
  [/\bcobol\b/, "COBOL"],
];

/** Suporte e infraestrutura: só entram com "Aceito suporte / help desk" ligado. */
const SUPPORT_RE =
  /\b(analista de suporte|suporte tecnico|suporte de ti|suporte ti|suporte n[123]|support analyst|support engineer|help ?desk|service desk|tecnico de ti|tecnico de informatica|tecnico em informatica|analista de infraestrutura|analista de redes|field service)\b/;

/**
 * Nomes de vaga de TI em empresas fora de tecnologia. "TI" sozinho só vale junto de um cargo
 * ("Assistente de TI", "Analista TI"), para não pegar "Gerente de Contas - TI" de vendas.
 */
const OTHER_SECTOR_IT_RE =
  /\b(analista de ti|analista ti|assistente de ti|assistente ti|auxiliar de ti|analista de tecnologia|analista de sistemas|analista de sistemas erp|analista (de )?erp|analista sap|consultor sap|analista totvs|analista protheus|analista de bi|analista bi|analista de business intelligence|analista de dados|analista de informacoes|analista de power bi|power bi|power platform|rpa|analista de automacao de processos|analista de projetos de ti|analista de governanca de ti|analista de seguranca da informacao|trainee de ti|trainee ti)\b/;

function isOtherSectorITTitle(title: string, support: boolean): boolean {
  return OTHER_SECTOR_IT_RE.test(title) || (support && SUPPORT_RE.test(title));
}

/** Fontes que só têm empresa de tecnologia (páginas de carreira de tech e sites remotos). */
const TECH_BOARD_SOURCES = new Set<UnifiedJob["source"]>([
  "Site da empresa",
  "Remotive",
  "RemoteOK",
  "Arbeitnow",
]);

/** Sinônimos leves de skills (chaves e valores já normalizados). */
const SKILL_SYNONYMS: Record<string, string[]> = {
  react: ["next", "react native"],
  next: ["react"],
  node: ["express", "nestjs"],
  express: ["node"],
  typescript: ["javascript"],
  javascript: ["typescript"],
  "power platform": ["power apps", "power automate", "power bi"],
  "power apps": ["power platform"],
  "power automate": ["power platform"],
  "power bi": ["power platform"],
  sql: ["mysql", "postgresql", "postgres", "sql server"],
  mysql: ["sql"],
  postgresql: ["postgres", "sql"],
};

/** Sinônimos das palavras de cargo usadas nas buscas. */
const ROLE_WORD_SYNONYMS: Record<string, string[]> = {
  desenvolvedor: ["desenvolvedora", "developer", "dev", "programador", "programadora", "engineer", "engenheiro", "engenheira"],
  desenvolvedora: ["desenvolvedor", "developer", "dev", "programadora", "programador"],
  developer: ["desenvolvedor", "desenvolvedora", "dev", "engineer"],
  analista: ["analyst", "analytics"],
  dados: ["data", "bi", "business intelligence"],
  data: ["dados"],
  engenheiro: ["engineer", "engenheira"],
  sistemas: ["systems", "software"],
  assistente: ["assistant"],
  auxiliar: ["assistente"],
  vendedor: ["vendas", "sales", "consultor", "executivo"],
  vendas: ["sales", "comercial"],
  comercial: ["vendas", "sales"],
  financeiro: ["financeira", "finance", "financial", "financas"],
  contabil: ["contabilidade", "accounting", "accountant"],
  logistica: ["logistics", "supply chain"],
  qualidade: ["quality"],
  producao: ["production", "manufacturing"],
  quimico: ["chemical", "chemist"],
  processos: ["process"],
  marketing: ["mkt"],
  rh: ["recursos humanos", "human resources", "people"],
  enfermeiro: ["nurse"],
};

/** Variações de gênero comuns no português: engenheiro/engenheira, vendedor/vendedora. */
function genderVariants(word: string): string[] {
  const out: string[] = [];
  if (word.endsWith("ora")) out.push(word.slice(0, -1));
  else if (word.endsWith("or")) out.push(`${word}a`);
  else if (word.endsWith("o")) out.push(`${word.slice(0, -1)}a`);
  else if (word.endsWith("a")) out.push(`${word.slice(0, -1)}o`);
  return out;
}

type ProfileTerms = {
  /** Cada busca/título vira uma lista de palavras que precisam estar no título da vaga. */
  roles: string[][];
  /** Skills normalizadas (com rótulo original para exibir). */
  skills: { label: string; terms: string[]; weak: boolean }[];
  exclude: string[];
  extraCities: string[];
  /** Empresas que você acompanha (normalizadas). */
  watch: string[];
};

const termsCache = new WeakMap<JobProfile, ProfileTerms>();

function profileTerms(profile: JobProfile): ProfileTerms {
  const hit = termsCache.get(profile);
  if (hit) return hit;

  const roles: string[][] = [];
  const seenRoles = new Set<string>();
  for (const phrase of [...splitList(profile.keywords), profile.headline]) {
    const words = coreWords(phrase);
    if (!words.length || words.length > 6) continue;
    const key = words.join(" ");
    if (seenRoles.has(key)) continue;
    seenRoles.add(key);
    roles.push(words);
  }

  // Sinônimo só vale se não for uma skill que você já listou (evita contar SQL três vezes).
  const skillLabels = splitList(profile.skills);
  const listed = new Set(skillLabels.map(normalizeText));
  const skills = skillLabels.map((label) => {
    const base = normalizeText(label);
    const synonyms = (SKILL_SYNONYMS[base] ?? []).filter((syn) => !listed.has(syn));
    return {
      label,
      terms: [base, ...synonyms],
      weak: WEAK_SKILLS.has(base),
    };
  });

  const result: ProfileTerms = {
    roles,
    skills,
    exclude: splitList(profile.excludeKeywords).map(normalizeText).filter((t) => t.length >= 2),
    extraCities: splitList(profile.extraCities).map(normalizeText).filter((t) => t.length >= 3),
    watch: splitList(profile.watchCompanies).map(normalizeText).filter((t) => t.length >= 2),
  };
  termsCache.set(profile, result);
  return result;
}

function roleMatches(title: string, words: string[]): boolean {
  return words.every((w) =>
    [w, ...genderVariants(w), ...(ROLE_WORD_SYNONYMS[w] ?? [])].some((v) => hasTerm(title, v)),
  );
}

/** Grande São Paulo e Baixada Santista (texto normalizado). */
const BAIXADA_RE =
  /\b(santos|sao vicente|guaruja|praia grande|cubatao|bertioga|mongagua|itanhaem|peruibe|baixada santista)\b/;

/** "São Paulo" só conta como cidade no início de cada local (evita "Agudos, São Paulo" = estado). */
const GREATER_SP_RE =
  /(^|; )sao paulo\b|\b(greater sao paulo|grande sao paulo|guarulhos|osasco|barueri|alphaville|santana de parnaiba|santo andre|sao bernardo|sao caetano|diadema|maua|ribeirao pires|cotia|taboao da serra|embu|itapecerica|carapicuiba|jandira|itapevi|mogi das cruzes|suzano|aruja|itaquaquecetuba|poa|ferraz de vasconcelos|caieiras|franco da rocha|cajamar)\b/;

const REMOTE_OPEN_TO_BRAZIL_RE =
  /\b(brasil|brazil|latam|latin america|south america|americas|worldwide|anywhere|global)\b|^remote$|^$/;

const COMPANY_SITE_SOURCES = new Set<UnifiedJob["source"]>(["Gupy", "Site da empresa"]);

function resolveWorkplace(job: UnifiedJob, blob: string): "remote" | "onsite" {
  if (job.workplace === "remote") return "remote";
  if (/\b(remoto|remote|home office)\b/.test(normalizeText(job.title))) return "remote";
  if (job.workplace === "onsite") return "onsite";
  return /\b(remoto|remote|home office|100% remoto)\b/.test(blob) ? "remote" : "onsite";
}

function daysSince(iso: string, now: number): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now - t) / 86_400_000));
}

/** True se a vaga cai fora pelos filtros de nível ou pelos termos a evitar. */
export function isExcludedJob(job: UnifiedJob, profile: JobProfile): boolean {
  const title = normalizeText(job.title);
  if (!profile.includeSenior && isSeniorTitle(title, isTechProfile(profile))) return true;
  if (isInternshipJob(job) && !profile.includeInternships) return true;
  if (MID_LEVEL_RE.test(title) && !JUNIOR_RE.test(title) && !profile.includeMidLevel) return true;
  const { exclude } = profileTerms(profile);
  return exclude.some((t) => hasTerm(title, t));
}

export function scoreJobForProfile(
  job: UnifiedJob,
  profile: JobProfile,
  now: number,
): ScoredJob | null {
  if (isExcludedJob(job, profile)) return null;

  const tech = isTechProfile(profile);
  const title = normalizeText(job.title);
  const company = normalizeText(job.company);
  if (tech && NON_DEV_RE.test(`${title} ${company}`)) return null;
  if (tech && !profile.includeSupportIT && SUPPORT_RE.test(title)) return null;

  const blob = normalizeText(
    `${job.title} ${job.company} ${job.description ?? ""} ${job.tags.join(" ")}`,
  );
  const terms = profileTerms(profile);

  // 1. A vaga é da sua área?
  const roleHit = terms.roles.some((words) => roleMatches(title, words));
  const titleSkills = terms.skills.filter((s) => !s.weak && s.terms.some((t) => hasTerm(title, t)));
  const blobSkills = terms.skills.filter((s) => s.terms.some((t) => hasTerm(blob, t)));
  const internship = isInternshipJob(job);
  const devTitle = tech && DEV_TITLE_RE.test(title);
  const otherSectorIT =
    tech && profile.includeOtherSectors && isOtherSectorITTitle(title, profile.includeSupportIT);

  const inArea =
    roleHit ||
    otherSectorIT ||
    titleSkills.length > 0 ||
    (devTitle && (JUNIOR_RE.test(title) || internship || blobSkills.length > 0)) ||
    blobSkills.filter((s) => !s.weak).length >= 3;
  if (!inArea) return null;

  const reasons: string[] = [];

  /*
   * A % mostrada é só ENCAIXE com você: nível (35) + cargo (30) + skills (25) + local (10).
   * "Vaga nova", "site da empresa" e "empresa que você acompanha" não mexem na %:
   * só sobem a vaga na lista (campo `rank`). Antes tudo somava junto e a mesma vaga
   * perdia 14 pontos de um dia pro outro só por envelhecer.
   */
  let fit = 0;

  // 2. Nível (até 35)
  const seniorTitle = isSeniorTitle(title, tech);
  if (seniorTitle) {
    // Só chega aqui com "Incluir sênior e gestão" ligado.
    fit += 15;
    reasons.push("Sênior/gestão");
  } else if (internship) {
    fit += 33;
    reasons.push("Estágio na sua área");
  } else if (JUNIOR_RE.test(title)) {
    fit += 35;
    reasons.push("Júnior/trainee no título");
  } else if (MID_LEVEL_RE.test(title)) {
    fit += 12;
    reasons.push("Pleno");
  } else if (JUNIOR_RE.test(blob)) {
    fit += 28;
    reasons.push("Perfil júnior na descrição");
  } else if (!SENIOR_RE.test(blob)) {
    fit += 22;
    reasons.push("Sem exigência sênior");
  } else if (profile.includeSenior || profile.includeMidLevel) {
    fit += 10;
  } else {
    return null;
  }

  // 3. Cargo (até 30)
  if (roleHit) {
    fit += 30;
    reasons.push("Cargo que você busca");
  } else if (otherSectorIT) {
    fit += 22;
    reasons.push("Cargo de TI que você aceita");
  } else if (titleSkills.length) {
    fit += 18;
  } else if (devTitle) {
    fit += 12;
  }

  // 4. Skills (até 25). Skill "fraca" (Git, Excel, HTML…) vale menos: quase toda vaga cita.
  const strongHits = blobSkills.filter((s) => !s.weak);
  const weakHits = blobSkills.filter((s) => s.weak);
  let skillPts = Math.min(25, strongHits.length * 7 + weakHits.length * 2);
  // LinkedIn e alguns sites não mandam a descrição: sem texto para conferir, nota neutra.
  const hasDescription = (job.description ?? "").trim().length >= 200 || job.tags.length >= 3;
  if (!hasDescription && skillPts < 12) {
    skillPts = 12;
    reasons.push("Sem descrição para conferir skills");
  } else if (blobSkills.length) {
    reasons.push(`Skills: ${[...strongHits, ...weakHits].slice(0, 4).map((s) => s.label).join(", ")}`);
  }
  fit += skillPts;

  // Stack no título que você não tem (Delphi, Java, iOS…): perde encaixe.
  if (tech) {
    const yours = normalizeText(profile.skills);
    const foreign = STACK_IN_TITLE.filter(
      ([re, label]) => re.test(title) && !re.test(yours) && !hasTerm(yours, normalizeText(label)),
    ).map(([, label]) => label);
    // "Java e React": se a vaga também cita uma skill sua no título, o desconto é menor.
    if (foreign.length) {
      fit -= titleSkills.length ? 8 : 18;
      reasons.push(`Pede ${foreign.slice(0, 2).join(" e ")} (fora das suas skills)`);
    }
  }

  // 5. Onde (até 10)
  const workplace = resolveWorkplace(job, blob);
  const location = normalizeText(job.location);
  if (workplace === "remote") {
    if (!profile.acceptRemote) return null;
    if (job.source !== "LinkedIn" && !REMOTE_OPEN_TO_BRAZIL_RE.test(location)) return null;
    fit += 10;
    reasons.push("Remoto");
  } else {
    if (!profile.acceptOnsite) return null;
    const inBaixada = profile.regionBaixada && BAIXADA_RE.test(location);
    const inGreaterSP = profile.regionGreaterSP && GREATER_SP_RE.test(location);
    const extraCity = terms.extraCities.find((c) => hasTerm(location, c));
    if (!inBaixada && !inGreaterSP && !extraCity) return null;
    // Com Baixada e Grande SP marcadas, a Baixada (mais perto) vale um pouco mais.
    fit += inBaixada || extraCity || !profile.regionBaixada ? 10 : 8;
    reasons.push(
      inBaixada
        ? "Presencial/híbrido · Baixada Santista"
        : inGreaterSP
          ? "Presencial/híbrido · Grande SP"
          : `Presencial/híbrido · ${job.location.split(",")[0]}`,
    );
  }

  // 6. Prioridade na lista (não entra na %)
  let priority = 0;
  if (COMPANY_SITE_SOURCES.has(job.source)) {
    priority += profile.preferCompanySites ? 6 : 2;
    reasons.push(`Site da ${job.company}`);
  }

  const ageDays = daysSince(job.publishedAt, now);
  if (ageDays !== null && ageDays > profile.maxAgeDays) return null;
  const isNew = Boolean(job.isNew) || (ageDays !== null && ageDays <= 2);
  if (ageDays !== null) {
    if (ageDays <= 1) priority += 8;
    else if (ageDays <= 3) priority += 5;
    else if (ageDays <= 7) priority += 2;
  }
  if (isNew) reasons.unshift("Vaga nova");

  // Empresa que você acompanha: sobe bastante e passa mesmo abaixo do encaixe mínimo.
  const watched = terms.watch.some((w) => hasTerm(company, w) || hasTerm(w, company));
  if (watched) {
    priority += 15;
    reasons.unshift("Empresa que você acompanha");
  }

  const score = Math.max(0, Math.min(100, fit));
  if (!watched && score < profile.minScore) return null;

  return {
    ...job,
    score,
    rank: score + priority,
    reasons,
    workplace,
    ageDays,
    isNew,
    sector: sectorForJob(job.company, TECH_BOARD_SOURCES.has(job.source)),
    watched,
  };
}

function dedupeKey(job: ScoredJob): string {
  return `${normalizeText(job.company)}|${normalizeText(job.title)}`;
}

function takeUnique(source: ScoredJob[], seen: Set<string>, max: number): ScoredJob[] {
  const picked: ScoredJob[] = [];
  for (const j of source) {
    const key = dedupeKey(j);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(j);
    if (picked.length >= max) break;
  }
  return picked;
}

export function rankJobsForProfile(
  jobs: UnifiedJob[],
  profile: JobProfile,
  limit = 40,
  now = Date.now(),
): ScoredJob[] {
  const scored: ScoredJob[] = [];
  for (const job of jobs) {
    const s = scoreJobForProfile(job, profile, now);
    if (s) scored.push(s);
  }
  scored.sort((a, b) => b.rank - a.rank || b.score - a.score);

  if (!profile.includeInternships) {
    return takeUnique(scored, new Set<string>(), limit);
  }

  // Com estágio ligado, garante espaço para as duas listas.
  const interns = scored.filter((j) => isInternshipJob(j));
  const others = scored.filter((j) => !isInternshipJob(j));
  const internSlots = Math.round(limit * 0.5);
  const seen = new Set<string>();
  const out = [...takeUnique(interns, seen, internSlots)];
  out.push(...takeUnique(others, seen, limit - out.length));
  if (out.length < limit) out.push(...takeUnique(interns, seen, limit - out.length));
  return out.slice(0, limit);
}
