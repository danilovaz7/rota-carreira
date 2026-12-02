import { fetchWithTimeout } from "@/lib/jobs/fetch-with-timeout";
import {
  buildCompanySiteTerms,
  buildInternshipSearchTerms,
  buildOtherSectorTerms,
  normalizeText,
} from "@/lib/jobs/profile-search-terms";
import type { JobProfile } from "@/types/job-hunt";
import type { UnifiedJob, Workplace } from "@/lib/jobs/types";
import { stripHtml } from "@/lib/jobs/strip-html";

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; jobs: UnifiedJob[] }>();

async function cached(key: string, loader: () => Promise<UnifiedJob[]>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.jobs;
  const jobs = await loader();
  if (jobs.length > 0) cache.set(key, { at: Date.now(), jobs });
  return jobs;
}

const UA = { "User-Agent": "Mozilla/5.0 (compatible; CentralEmprego/1.0)" };

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = [];
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const item = items[i++];
      try {
        out.push(await fn(item));
      } catch {
        // one failed board/page must not drop the others
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function remoteFromText(text: string): Workplace {
  return /\b(remote|remoto|home office)\b/i.test(text) ? "remote" : "onsite";
}

/** Sites de carreira hospedados no Greenhouse (token do board → nome exibido). */
export const GREENHOUSE_COMPANIES: Record<string, string> = {
  nubank: "Nubank",
  inter: "Banco Inter",
  c6bank: "C6 Bank",
  xpinc: "XP Inc.",
  btgpactual: "BTG Pactual",
  stone: "Stone",
  quintoandar: "QuintoAndar",
  vtex: "VTEX",
  ebanx: "EBANX",
  wildlifestudios: "Wildlife Studios",
  gympass: "Wellhub (Gympass)",
  rdstation: "RD Station",
  thoughtworks: "Thoughtworks",
  jusbrasil: "Jusbrasil",
  blip: "Blip",
};

export const LEVER_COMPANIES: Record<string, string> = {
  ciandt: "CI&T",
  neon: "Neon",
  cloudwalk: "CloudWalk",
};

type GreenhouseJob = {
  id: number;
  title: string;
  absolute_url: string;
  location: { name: string };
  first_published?: string;
  updated_at: string;
  content?: string;
};

async function fetchGreenhouseBoard(token: string, company: string): Promise<UnifiedJob[]> {
  const res = await fetchWithTimeout(
    `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`,
    { headers: UA },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { jobs: GreenhouseJob[] };
  return (data.jobs ?? []).map((j) => {
    const description = j.content
      ? stripHtml(j.content.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")).slice(0, 3000)
      : undefined;
    return {
      id: `greenhouse-${token}-${j.id}`,
      source: "Site da empresa" as const,
      title: j.title,
      company,
      url: j.absolute_url,
      location: j.location?.name ?? "",
      tags: [],
      publishedAt: j.first_published ?? j.updated_at,
      description,
      workplace: remoteFromText(`${j.location?.name ?? ""} ${j.title}`),
    };
  });
}

type LeverPosting = {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt: number;
  workplaceType?: string;
  categories?: { location?: string; allLocations?: string[]; commitment?: string };
  descriptionPlain?: string;
};

async function fetchLeverBoard(token: string, company: string): Promise<UnifiedJob[]> {
  const res = await fetchWithTimeout(`https://api.lever.co/v0/postings/${token}?mode=json`, {
    headers: UA,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as LeverPosting[];
  return data.map((j) => {
    const locations = j.categories?.allLocations?.length
      ? j.categories.allLocations
      : [j.categories?.location ?? ""];
    return {
      id: `lever-${token}-${j.id}`,
      source: "Site da empresa" as const,
      title: j.text,
      company,
      url: j.hostedUrl,
      location: locations.filter(Boolean).join("; "),
      tags: [j.categories?.commitment ?? ""].filter(Boolean),
      publishedAt: new Date(j.createdAt).toISOString(),
      description: j.descriptionPlain?.slice(0, 3000),
      workplace:
        j.workplaceType === "remote"
          ? ("remote" as const)
          : j.workplaceType
            ? ("onsite" as const)
            : remoteFromText(locations.join(" ")),
    };
  });
}

type EightfoldPosition = {
  id: number;
  name: string;
  locations: string[];
  standardizedLocations?: string[];
  postedTs: number;
  department?: string;
  workLocationOption?: string;
};

const MELI_QUERIES = ["software", "developer", "desenvolvedor", "engineer", "junior", "trainee"];

export async function fetchMercadoLivreJobs(profile?: JobProfile): Promise<UnifiedJob[]> {
  // Fora de TI, busca pelos termos do próprio perfil (logística, financeiro, RH…).
  const queries =
    profile?.careerArea === "other" ? buildCompanySiteTerms(profile, 6) : MELI_QUERIES;
  if (!queries.length) return [];
  return cached(`meli:${queries.join("|")}`, async () => {
    const pages = queries.flatMap((query) =>
      [0, 10, 20].map((start) => ({ query, start })),
    );
    const results = await mapLimit(pages, 4, async ({ query, start }) => {
      const params = new URLSearchParams({
        domain: "mercadolibre.com",
        query,
        location: "Brazil",
        start: String(start),
        num: "10",
      });
      const res = await fetchWithTimeout(
        `https://mercadolibre.eightfold.ai/api/pcsx/search?${params}`,
        { headers: { ...UA, Accept: "application/json" } },
      );
      if (!res.ok) return [];
      const data = (await res.json()) as { data?: { positions?: EightfoldPosition[] } };
      return data.data?.positions ?? [];
    });

    const byId = new Map<number, EightfoldPosition>();
    for (const page of results) for (const p of page) byId.set(p.id, p);

    return [...byId.values()].map((p) => ({
      id: `meli-${p.id}`,
      source: "Site da empresa" as const,
      title: p.name,
      company: "Mercado Livre / Mercado Pago",
      url: `https://mercadolibre.eightfold.ai/careers/job/${p.id}`,
      location: (p.standardizedLocations?.length ? p.standardizedLocations : p.locations).join("; "),
      tags: [p.department ?? ""].filter(Boolean),
      publishedAt: new Date(p.postedTs * 1000).toISOString(),
      workplace: p.workLocationOption === "remote" ? ("remote" as const) : ("onsite" as const),
    }));
  });
}

type GupyJob = {
  id: number;
  name: string;
  description?: string;
  careerPageName?: string;
  type?: string;
  publishedDate: string;
  workplaceType?: string;
  city?: string;
  state?: string;
  jobUrl: string;
};

const GUPY_TERMS = [
  "desenvolvedor",
  "desenvolvedora",
  "developer",
  "programador",
  "software",
  "full stack",
  "front-end",
  "back-end",
  "trainee",
  "analista de sistemas",
  "analista de desenvolvimento",
  "power platform",
];

/** Gupy career pages whose display name is a slogan rather than the company. */
const GUPY_COMPANY_NAMES: Record<string, string> = {
  vemproitau: "Itaú Unibanco",
  internationalexperienceitau: "Itaú Unibanco",
  ambev: "Ambev",
  localiza: "Localiza",
  fcamara: "FCamara",
  vagasstefanini: "Stefanini",
  stone: "Stone",
};

const EXCLUDED_GUPY_TYPES = new Set([
  "vacancy_type_internship",
  "vacancy_type_apprentice",
  "vacancy_type_talent_pool",
]);

function gupyCompanyName(job: GupyJob): string {
  const sub = job.jobUrl.match(/^https?:\/\/([^.]+)\.gupy\.io/)?.[1] ?? "";
  if (GUPY_COMPANY_NAMES[sub]) return GUPY_COMPANY_NAMES[sub];
  const name = (job.careerPageName ?? "").trim();
  const looksLikeSlogan =
    !name || name.length > 35 || /[#!]|^(venha|vem|seja|junte|trabalhe|carreiras|fa[cç]a)/i.test(name);
  if (!looksLikeSlogan) return name;
  return sub ? sub.charAt(0).toUpperCase() + sub.slice(1) : "Empresa (Gupy)";
}

export async function fetchGupyJobs(
  searchTerms?: string[],
  includeInternships = false,
  profile?: JobProfile,
): Promise<UnifiedJob[]> {
  // A Gupy busca pelo nome da vaga: termos curtos (sem "júnior") trazem muito mais resultado.
  const profileTerms = profile
    ? buildCompanySiteTerms(profile)
    : searchTerms?.length
      ? searchTerms.slice(0, 8)
      : GUPY_TERMS;
  const internTerms =
    includeInternships && profile ? buildInternshipSearchTerms(profile) : [];
  const otherSectorTerms = profile ? buildOtherSectorTerms(profile) : [];
  // Repetidos (sem acento/maiúscula) saem: "Analista de Dados" do perfil não roda duas vezes.
  const seenTerms = new Set<string>();
  const terms = [...(includeInternships ? internTerms : []), ...profileTerms, ...otherSectorTerms].filter(
    (t) => {
      const key = normalizeText(t);
      if (seenTerms.has(key)) return false;
      seenTerms.add(key);
      return true;
    },
  );
  const offsets = includeInternships ? [0, 100, 200, 300] : [0, 100, 200];
  const cacheKey = `gupy:${includeInternships ? "i:" : ""}${terms.join("|").slice(0, 240)}`;
  return cached(cacheKey, async () => {
    // Cada termo pagina só enquanto vier página cheia; termos rodam em paralelo.
    const results = await mapLimit(terms, 6, async (term) => {
      const found: GupyJob[] = [];
      for (const offset of offsets) {
        const params = new URLSearchParams({ jobName: term, limit: "100", offset: String(offset) });
        const res = await fetchWithTimeout(`https://portal.gupy.io/api/job-search/jobs?${params}`, {
          headers: { ...UA, Accept: "application/json" },
        });
        if (!res.ok) break;
        const data = (await res.json()) as { data?: GupyJob[] };
        const page = data.data ?? [];
        found.push(...page);
        if (page.length < 100) break;
      }
      return found;
    });

    const byId = new Map<number, GupyJob>();
    for (const page of results) for (const j of page) byId.set(j.id, j);

    const excludedTypes = includeInternships
      ? new Set(["vacancy_type_talent_pool"])
      : EXCLUDED_GUPY_TYPES;

    return [...byId.values()]
      .filter((j) => !excludedTypes.has(j.type ?? ""))
      .map((j) => ({
        id: `gupy-${j.id}`,
        source: "Gupy" as const,
        title: j.name,
        company: gupyCompanyName(j),
        url: j.jobUrl.split("?")[0],
        location: [j.city, j.state].filter(Boolean).join(", "),
        tags:
          j.type === "vacancy_type_trainee"
            ? ["trainee"]
            : j.type === "vacancy_type_internship" || j.type === "vacancy_type_apprentice"
              ? ["estágio"]
              : [],
        publishedAt: j.publishedDate,
        description: j.description?.slice(0, 3000),
        workplace: j.workplaceType === "remote" ? ("remote" as const) : ("onsite" as const),
      }));
  });
}

export async function fetchCompanyBoardJobs(): Promise<UnifiedJob[]> {
  return cached("company-boards", async () => {
    const boards = [
      ...Object.entries(GREENHOUSE_COMPANIES).map(([t, n]) => () => fetchGreenhouseBoard(t, n)),
      ...Object.entries(LEVER_COMPANIES).map(([t, n]) => () => fetchLeverBoard(t, n)),
    ];
    const results = await mapLimit(boards, 6, (load) => load());
    return results.flat();
  });
}

export async function fetchAllCompanySiteJobs(
  searchTerms?: string[],
  includeInternships = false,
  profile?: JobProfile,
  sources: { gupy: boolean; companies: boolean } = { gupy: true, companies: true },
): Promise<UnifiedJob[]> {
  const tasks: Promise<UnifiedJob[]>[] = [];
  if (sources.gupy) tasks.push(fetchGupyJobs(searchTerms, includeInternships, profile));
  if (sources.companies) tasks.push(fetchCompanyBoardJobs(), fetchMercadoLivreJobs(profile));
  const results = await Promise.allSettled(tasks);
  return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

export const MONITORED_COMPANIES = [
  "Itaú (Gupy)",
  "Mercado Livre / Mercado Pago",
  ...Object.values(GREENHOUSE_COMPANIES),
  ...Object.values(LEVER_COMPANIES),
  "+ milhares de empresas na Gupy (Ambev, Localiza, Stefanini…)",
];
