export type CategoriaPeixe =
  | "Ciclídeos"
  | "Tetras"
  | "Acarás"
  | "Barbos"
  | "Bettas"
  | "Guppys e Molinésias"
  | "Camarões e Fundo"
  | "Japonês"
  | "Killifish"
  | "Outros";

export const ORDEM_CATEGORIAS: CategoriaPeixe[] = [
  "Ciclídeos",
  "Tetras",
  "Acarás",
  "Guppys e Molinésias",
  "Bettas",
  "Barbos",
  "Camarões e Fundo",
  "Japonês",
  "Killifish",
  "Outros",
];

export function normalizarBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function letraInicialPeixe(nome: string): string {
  const limpo = normalizarBusca(nome).replace(/^[^a-z0-9]+/, "");
  const primeira = limpo.charAt(0).toUpperCase();
  return /[A-Z]/.test(primeira) ? primeira : "#";
}

const REGRAS_CATEGORIA: Array<{
  categoria: CategoriaPeixe;
  termos: string[];
}> = [
  {
    categoria: "Acarás",
    termos: ["acara", "bandeira", "disco"],
  },
  {
    categoria: "Bettas",
    termos: ["betta", "beta ", "brta ", "beta macho", "beta femea"],
  },
  {
    categoria: "Tetras",
    termos: ["tetra", "neon", "piaba", "buenos aires", "matogrosso", "tanicthys"],
  },
  {
    categoria: "Barbos",
    termos: ["barbo", "titeia", "sumatra", "s. garrafa", "s. panda", "garrafa"],
  },
  {
    categoria: "Guppys e Molinésias",
    termos: ["guppy", "molinesia", "platy", "espada"],
  },
  {
    categoria: "Camarões e Fundo",
    termos: [
      "camarao",
      "coridora",
      "corydora",
      "coridra",
      "limpa vidro",
      "lagosta",
      "cascudo",
      "otocinclus",
    ],
  },
  {
    categoria: "Japonês",
    termos: ["japones", "kinguio", "telescopio", "oranda", "cometa"],
  },
  {
    categoria: "Killifish",
    termos: ["kilifhis", "killifish", "gardnere", "australe", "lampiey"],
  },
  {
    categoria: "Ciclídeos",
    termos: [
      "aulonocara",
      "auratus",
      "socolofi",
      "zebra",
      "demasone",
      "demasoni",
      "labidocromis",
      "labidochromis",
      "golfinho",
      "ramireze",
      "ramirese",
      "ramirezi",
      "cacatuoide",
      "jack dampsei",
      "jack dempsey",
      "hero",
      "tilapia",
      "cubano",
      "venustos",
      "texas",
      "boca de fogo",
      "compressceips",
      "sispillums",
      "green terror",
      "ciclassoma",
      "cichlasoma",
      "papagaio",
      "flawerhon",
      "flowerhorn",
      "oscar",
      "kribenses",
      "kribrnses",
      "kribensis",
      "ciclideo",
    ],
  },
];

export function detectarCategoriaPeixe(nome: string): CategoriaPeixe {
  const norm = `${normalizarBusca(nome)} `;
  for (const regra of REGRAS_CATEGORIA) {
    if (regra.termos.some((termo) => norm.includes(termo))) {
      return regra.categoria;
    }
  }
  return "Outros";
}
