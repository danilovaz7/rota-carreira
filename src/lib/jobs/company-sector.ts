import { normalizeText } from "@/lib/jobs/profile-search-terms";

/**
 * Setor da empresa, deduzido pelo nome.
 * - "tech": empresa de tecnologia (software, consultoria de TI, fintech…)
 * - "other": empresa de outro setor que contrata TI (porto, banco, hospital…), com `label`
 * - "unknown": não deu para saber; aparece só em "Todos os setores"
 */
export type CompanySector =
  | { kind: "tech" }
  | { kind: "other"; label: SectorLabel }
  | { kind: "unknown" };

export type SectorLabel =
  | "Porto e logística"
  | "Banco e seguros"
  | "Saúde"
  | "Indústria e energia"
  | "Varejo"
  | "Educação"
  | "Setor público"
  | "Outro setor";

/**
 * Empresas conhecidas (nome normalizado → setor). Confere por palavra inteira, então
 * "inter" pega "Banco Inter" mas não "Interativa". Vem antes das pistas do nome porque
 * "Banco Inter" é fintech, não banco tradicional.
 */
const KNOWN: [string, "tech" | SectorLabel][] = [
  // Tecnologia (inclui fintechs e varejo digital, que contratam como empresa de tech)
  ...[
    "nubank", "banco inter", "inter&co", "xp inc", "xp investimentos", "btg pactual digital",
    "ci&t", "cit", "stefanini", "totvs", "accenture", "ibm", "globant", "zup", "picpay", "stone",
    "pagbank", "pagseguro", "mercado livre", "mercado pago", "ifood", "thoughtworks", "capgemini",
    "compass uol", "dbserver", "sinqia", "cielo", "getnet", "ebanx", "creditas", "quintoandar",
    "olist", "vtex", "rd station", "conta azul", "sankhya", "senior sistemas", "linx", "tivit",
    "ntt data", "kyndryl", "dxc", "deloitte", "everis", "foursys", "gft", "act digital",
    "magalu", "luizalabs", "wildlife", "hotmart", "loft", "neon", "c6 bank", "will bank",
    "gupy", "tecnospeed", "nava", "venturus", "eldorado", "cesar", "softplan", "datum",
  ].map((n) => [n, "tech"] as [string, "tech"]),
  // Porto e logística (forte na Baixada)
  ...[
    "dp world", "santos brasil", "btp", "brasil terminal portuario", "ecoporto", "rumo", "maersk",
    "msc", "hapag lloyd", "cma cgm", "mrs logistica", "vli", "localfrio", "deicmar", "marimex",
    "wilson sons", "libra", "ultracargo", "copersucar", "dhl", "fedex", "jsl", "tegma", "braspress",
    "jadlog", "loggi", "fm logistic", "id logistics", "mercosul line", "aliança", "log in",
    "santos port authority", "autoridade portuaria", "codesp", "tiplam", "tgg", "tes",
  ].map((n) => [n, "Porto e logística"] as [string, SectorLabel]),
  ...[
    "itau", "bradesco", "santander", "caixa", "banco do brasil", "sicredi", "sicoob", "safra",
    "btg pactual", "porto seguro", "sulamerica", "mapfre", "tokio marine", "allianz",
    "zurich", "liberty", "b3", "serasa", "boa vista",
  ].map((n) => [n, "Banco e seguros"] as [string, SectorLabel]),
  ...[
    "unimed", "einstein", "sirio libanes", "dasa", "fleury", "hapvida", "rede d or", "amil",
    "raia drogasil", "rd saude", "beneficencia portuguesa", "santa casa", "hcor", "oswaldo cruz",
    "prevent senior", "notredame", "sabin", "hermes pardini",
  ].map((n) => [n, "Saúde"] as [string, SectorLabel]),
  ...[
    "usiminas", "petrobras", "ambev", "vale", "braskem", "gerdau", "raizen", "natura", "unilever",
    "nestle", "basf", "ype", "cargill", "bunge", "jbs", "brf", "suzano", "klabin", "weg",
    "embraer", "votorantim", "cosan", "comgas", "sabesp", "eletrobras", "cpfl", "enel", "edp",
    "engie", "neoenergia", "white martins", "yara", "mosaic", "cutrale", "heineken", "coca cola",
  ].map((n) => [n, "Indústria e energia"] as [string, SectorLabel]),
  ...[
    "carrefour", "assai", "gpa", "pao de acucar", "renner", "riachuelo", "c&a", "americanas",
    "boticario", "grupo boticario", "via", "casas bahia", "leroy merlin", "decathlon", "centauro",
    "grupo sbf", "atacadao", "dia", "sonda", "extra", "drogasil", "pague menos", "kalunga",
  ].map((n) => [n, "Varejo"] as [string, SectorLabel]),
  ...[
    "cogna", "yduqs", "ser educacional", "unisanta", "unimes", "unisantos", "senac", "sesi",
    "senai", "sesc", "fatec", "etec", "centro paula souza", "anhanguera", "estacio", "kroton",
  ].map((n) => [n, "Educação"] as [string, SectorLabel]),
];

/** Pistas no nome da empresa, na ordem em que são testadas. */
const NAME_HINTS: [RegExp, "tech" | SectorLabel][] = [
  [/\b(porto|portuari[ao]|terminal|terminais|logistica|logistics|transportes?|transportadora|cargo|shipping|navegacao|maritim[ao]|armazen?s?|armazem|frete|log)\b/, "Porto e logística"],
  [/\b(banco|bank|seguros?|seguradora|financeira|credito|cooperativa|previdencia|capitalizacao|corretora)\b/, "Banco e seguros"],
  [/\b(hospital|clinica|saude|medic[ao]s?|laboratorio|diagnosticos|odonto|farmaceutica|farma)\b/, "Saúde"],
  [/\b(industria|industrial|metalurgica|siderurgica|quimica|alimentos|bebidas|agro|agricola|energia|eletrica|mineracao|petroleo|gas|papel|celulose|fertilizantes|usina|cimento|automotiva)\b/, "Indústria e energia"],
  [/\b(supermercados?|varejo|lojas?|atacad[oa]|atacarejo|magazine|drogaria|farmacia|calcados|moda)\b/, "Varejo"],
  [/\b(escola|colegio|universidade|faculdade|educacao|educacional|ensino|instituto federal)\b/, "Educação"],
  [/\b(prefeitura|governo|secretaria|tribunal|municipal|estadual|federal|camara|assembleia|ministerio)\b/, "Setor público"],
  [/\b(tecnologia|tech|technologies|technology|software|sistemas|digital|labs|ti|informatica|solutions|solucoes|cloud|data|dados|dev|ai|saas|app|apps|consultoria de ti)\b|\.io\b/, "tech"],
];

// Nome mais longo primeiro: "btg pactual digital" antes de "btg pactual".
const KNOWN_SORTED: [string, "tech" | SectorLabel][] = KNOWN.map(
  ([n, v]) => [normalizeText(n), v] as [string, "tech" | SectorLabel],
).sort((a, b) => b[0].length - a[0].length);

const cache = new Map<string, CompanySector>();

function toSector(v: "tech" | SectorLabel): CompanySector {
  return v === "tech" ? { kind: "tech" } : { kind: "other", label: v };
}

export function classifyCompany(company: string): CompanySector {
  const name = normalizeText(company);
  if (!name || name === "—") return { kind: "unknown" };
  const hit = cache.get(name);
  if (hit) return hit;

  let result: CompanySector = { kind: "unknown" };
  const padded = ` ${name} `;
  // Nome curto ("via", "dia", "btp", "vale") só vale no começo do nome, para não pegar
  // "Bom Dia Transportes" ou "Vale do Ribeira Alimentos".
  const k = KNOWN_SORTED.find(([n]) =>
    n.length <= 5 ? name === n || name.startsWith(`${n} `) : padded.includes(` ${n} `),
  );
  if (k) result = toSector(k[1]);
  else {
    const h = NAME_HINTS.find(([re]) => re.test(name));
    if (h) result = toSector(h[1]);
  }
  cache.set(name, result);
  return result;
}

/** Vagas que vêm de páginas de carreira de empresas de tech ou de sites remotos são de tech. */
export function sectorForJob(company: string, fromTechBoard: boolean): CompanySector {
  const s = classifyCompany(company);
  if (s.kind === "unknown" && fromTechBoard) return { kind: "tech" };
  return s;
}
