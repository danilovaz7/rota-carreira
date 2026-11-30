import type { Application, JobProfile } from "@/types/job-hunt";
import { computeMatchScore } from "@/lib/prepare-application";
import { splitList } from "@/lib/jobs/profile-search-terms";

/** Limite de caracteres da nota de convite que usamos (o plano grátis do LinkedIn aceita notas curtas). */
export const CONNECTION_NOTE_MAX = 200;

/** Empresa vazia ou marcada como "—" não serve para buscar pessoas. */
export function hasCompany(app: Application): boolean {
  const c = app.company.trim();
  return c.length > 1 && c !== "—" && c !== "-";
}

/** Nome da empresa sem sufixos jurídicos ("S.A.", "Ltda"), que atrapalham a busca e o texto. */
function cleanCompany(company: string): string {
  let c = company.replace(/\s+/g, " ").trim();
  const suffix = /[\s,-]+(ltda\.?|s\.?\s?\/?a\.?|eireli|me|epp|inc\.?|llc|ltd\.?)$/i;
  while (suffix.test(c)) c = c.replace(suffix, "").trim();
  return c.replace(/[.,-]+$/, "").trim() || company.trim();
}

function peopleSearch(keywords: string): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(keywords)}`;
}

/**
 * Buscas de pessoas no LinkedIn já filtradas pela empresa.
 * Só abrem a página de busca: quem escolhe a pessoa e envia é você (nada é automatizado no LinkedIn).
 */
export function buildRecruiterSearches(app: Application, profile: JobProfile) {
  const company = cleanCompany(app.company);
  const tech = profile.careerArea !== "other";
  return [
    {
      id: "recrutamento",
      label: "Recrutamento",
      hint: "Recrutadores e talent acquisition da empresa",
      href: peopleSearch(
        `${company} (recrutadora OR recrutador OR recruiter OR "talent acquisition" OR "tech recruiter")`,
      ),
    },
    {
      id: "lideranca",
      label: "Liderança da área",
      hint: tech ? "Quem lidera o time de tecnologia ou dados" : "Quem lidera a área da vaga",
      href: peopleSearch(
        tech
          ? `${company} ("tech lead" OR "gerente de tecnologia" OR "coordenador de TI" OR "head de dados" OR "engineering manager")`
          : `${company} (gerente OR coordenador OR coordenadora OR supervisor)`,
      ),
    },
  ];
}

function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] ?? "";
}

function topSkills(profile: JobProfile, app: Application, n: number): string[] {
  const { matched } = computeMatchScore(profile, app.jobDescription ?? "");
  const pool = matched.length ? matched : splitList(profile.skills);
  return pool.slice(0, n);
}

function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`;
}

/** Nota curta para o convite de conexão (até 200 caracteres). */
export function buildConnectionNote(profile: JobProfile, app: Application): string {
  const name = firstName(profile.fullName) || "[seu nome]";
  const role = app.title.trim() || "a vaga";
  // Entre parênteses para não errar o gênero ("na Nubank", "no Itaú").
  const company = hasCompany(app) ? ` (${cleanCompany(app.company)})` : "";
  for (const n of [3, 2, 1, 0]) {
    const skills = topSkills(profile, app, n);
    const middle = skills.length ? ` Trabalho com ${joinPt(skills)} e adoraria conversar.` : " Adoraria conversar sobre a oportunidade.";
    const note = `Olá! Me candidatei à vaga de ${role}${company}.${middle} Obrigado! ${name}`;
    if (note.length <= CONNECTION_NOTE_MAX) return note;
  }
  return `Olá! Me candidatei à vaga de ${role}. Adoraria conversar. ${name}`.slice(0, CONNECTION_NOTE_MAX);
}

/** Mensagem mais completa: para depois que a pessoa aceitar o convite, ou para e-mail. */
export function buildRecruiterMessage(profile: JobProfile, app: Application): string {
  const name = profile.fullName.trim() || "[Seu nome]";
  const role = app.title.trim() || "[cargo]";
  const company = hasCompany(app) ? ` (${cleanCompany(app.company)})` : "";
  const skills = topSkills(profile, app, 4);
  const headline = profile.headline.trim();
  const who = headline ? `Sou ${headline}` : "Estou buscando minha próxima oportunidade";
  const exp = skills.length ? `, com experiência em ${joinPt(skills)}` : "";
  const summary = profile.resumeSummary.trim().split(/(?<=[.!?])\s+/)[0] ?? "";
  const linkedin = profile.linkedInUrl.trim();

  return [
    "Olá, tudo bem?",
    "",
    `Me candidatei à vaga de ${role}${company} e queria me apresentar rapidamente. ${who}${exp}.${summary ? ` ${summary}` : ""}`,
    "",
    "Se fizer sentido, adoraria conversar sobre a vaga. Obrigado pela atenção!",
    "",
    name,
    ...(linkedin ? [linkedin] : []),
  ].join("\n");
}

/** Vagas enviadas (ou em entrevista) que ainda não tiveram contato com alguém da empresa. */
export function needsContact(app: Application): boolean {
  return (app.status === "applied" || app.status === "interview") && !app.contactedAt;
}
