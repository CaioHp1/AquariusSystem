export interface PeixeImportadoDraft {
  nome: string;
  preco: number;
  disponivel: boolean;
}

export interface ResultadoAnaliseImportacao {
  itens: PeixeImportadoDraft[];
  avisos: string[];
}

export function normalizarTexto(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function limparNomePeixe(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 150);
}

export function parsePrecoBR(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0 || raw > 100000) return null;
    return Math.round(raw * 100) / 100;
  }

  if (typeof raw !== "string") return null;

  let text = raw.trim();
  if (!text) return null;

  // Corrige erros comuns de OCR dentro de valores monetários
  text = text
    .replace(/R\s*[\$S5]/gi, "")
    .replace(/\$/g, "")
    .replace(/(\d)[Oo](?=\d|[,\.]|$)/g, "$10")
    .replace(/([,\.])[Oo]{2}\b/g, "$100")
    .replace(/[^\d,\.]/g, "");

  if (!text) return null;

  const hasComma = text.includes(",");
  const hasDot = text.includes(".");

  let normalized = text;
  if (hasComma && hasDot) {
    if (text.lastIndexOf(",") > text.lastIndexOf(".")) {
      normalized = text.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = text.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = text.replace(",", ".");
  } else if (hasDot) {
    if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
      normalized = text.replace(/\./g, "");
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0 || num > 100000) return null;
  return Math.round(num * 100) / 100;
}

export function parseDisponivel(raw: unknown): boolean | null {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw > 0;
  if (typeof raw !== "string") return null;
  const norm = normalizarTexto(raw);
  if (!norm) return null;
  if (["sim", "s", "disponivel", "ativo", "true", "yes", "ok", "1"].includes(norm)) {
    return true;
  }
  if (
    [
      "nao",
      "n",
      "indisponivel",
      "esgotado",
      "inativo",
      "false",
      "no",
      "0",
    ].includes(norm)
  ) {
    return false;
  }
  return null;
}

const HEADER_MATCHERS = {
  nome: [
    "nome vulgar",
    "nome popular",
    "nome",
    "peixe",
    "especie",
    "produto",
    "item",
    "descricao",
    "animal",
    "fish",
    "name",
  ],
  preco: [
    "r$",
    "preco",
    "preco unit",
    "preco unitario",
    "valor",
    "valor unitario",
    "vlr",
    "price",
    "custo",
    "tabela",
  ],
  disponivel: ["disponivel", "status", "situacao", "ativo", "available"],
};

function matchHeaderColumn(
  cellText: string
): keyof typeof HEADER_MATCHERS | null {
  const norm = normalizarTexto(cellText);
  if (!norm) return null;

  // Ignora colunas como "Pedido" (que costumam ter fórmulas R$ 0,00)
  if (["pedido", "subtotal", "total", "qtd", "quantidade"].includes(norm)) {
    return null;
  }

  const order: Array<keyof typeof HEADER_MATCHERS> = [
    "preco",
    "disponivel",
    "nome",
  ];

  for (const field of order) {
    const candidates = HEADER_MATCHERS[field];
    if (
      candidates.some(
        (c) => norm === c || norm.startsWith(`${c} `) || norm.includes(c)
      )
    ) {
      return field;
    }
  }
  return null;
}

const IGNORED_ROW_PREFIXES = [
  "total",
  "subtotal",
  "obs:",
  "obs ",
  "observacao",
  "observacoes",
  "conta para deposito",
  "itau",
  "agencia",
  "conta ",
  "cpf",
  "cnpj",
  "chave pix",
  "cliente:",
  "data:",
];

function isIgnoredRow(nomeNormalizado: string): boolean {
  return IGNORED_ROW_PREFIXES.some(
    (prefix) =>
      nomeNormalizado === prefix || nomeNormalizado.startsWith(prefix)
  );
}

export function parseRowsParaPeixes(
  rows: unknown[][]
): ResultadoAnaliseImportacao {
  const avisos: string[] = [];
  const linhasValidas = rows.filter(
    (row) =>
      Array.isArray(row) &&
      row.some(
        (cell) =>
          cell !== null && cell !== undefined && String(cell).trim() !== ""
      )
  );

  if (linhasValidas.length === 0) {
    return { itens: [], avisos: ["A planilha está vazia."] };
  }

  // Varre até as primeiras 25 linhas para localizar o cabeçalho (ex.: linha 8 "NOME VULGAR" | "R$")
  let headerRowIdx = -1;
  let colMap: Partial<Record<keyof typeof HEADER_MATCHERS, number>> = {};

  const maxScan = Math.min(25, linhasValidas.length);
  for (let r = 0; r < maxScan; r++) {
    const row = linhasValidas[r];
    const candidateMap: Partial<Record<keyof typeof HEADER_MATCHERS, number>> =
      {};

    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (cell === null || cell === undefined) continue;
      const matched = matchHeaderColumn(String(cell));
      if (matched && candidateMap[matched] === undefined) {
        candidateMap[matched] = c;
      }
    }

    if (candidateMap.nome !== undefined && candidateMap.preco !== undefined) {
      headerRowIdx = r;
      colMap = candidateMap;
      break;
    }
  }

  const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;

  if (headerRowIdx === -1) {
    const colCount = Math.max(...linhasValidas.map((r) => r.length));
    let nomeCol: number | undefined;
    let precoCol: number | undefined;

    for (let c = 0; c < colCount; c++) {
      let textCount = 0;
      let priceCount = 0;

      for (const row of linhasValidas.slice(0, 40)) {
        const val = row[c];
        if (val === null || val === undefined || String(val).trim() === "")
          continue;
        if (parsePrecoBR(val) !== null) {
          priceCount++;
        } else if (/[a-zA-ZÀ-ÿ]{2,}/.test(String(val))) {
          textCount++;
        }
      }

      if (nomeCol === undefined && textCount >= 1) {
        nomeCol = c;
      } else if (precoCol === undefined && priceCount >= 1) {
        precoCol = c;
      }
    }

    colMap = {
      nome: nomeCol ?? 0,
      preco: precoCol ?? 1,
    };

    avisos.push(
      "Cabeçalho não identificado automaticamente; colunas de Nome e Valor inferidas pelo conteúdo."
    );
  }

  const itens: PeixeImportadoDraft[] = [];
  let ignoradosSemPreco = 0;

  for (let r = startRow; r < linhasValidas.length; r++) {
    const row = linhasValidas[r];
    const rawNome =
      colMap.nome !== undefined ? String(row[colMap.nome] ?? "").trim() : "";
    const nomeLimpo = limparNomePeixe(rawNome);

    if (!nomeLimpo || nomeLimpo.length < 2) continue;

    const normNome = normalizarTexto(nomeLimpo);
    if (isIgnoredRow(normNome)) continue;

    const rawPreco = colMap.preco !== undefined ? row[colMap.preco] : null;
    const preco = parsePrecoBR(rawPreco);

    if (preco === null) {
      ignoradosSemPreco++;
      continue;
    }

    const rawDisp =
      colMap.disponivel !== undefined
        ? parseDisponivel(row[colMap.disponivel])
        : null;

    itens.push({
      nome: nomeLimpo,
      preco,
      disponivel: rawDisp ?? true,
    });
  }

  if (itens.length === 0) {
    avisos.push(
      "Nenhum peixe com nome e valor válidos foi encontrado na planilha."
    );
  } else if (ignoradosSemPreco > 0) {
    avisos.push(
      `${ignoradosSemPreco} ${
        ignoradosSemPreco === 1
          ? "linha sem valor foi ignorada"
          : "linhas sem valor (ou títulos de seção) foram ignoradas"
      } automaticamente.`
    );
  }

  return { itens, avisos };
}

export function parseTextoParaPeixes(
  rawText: string
): ResultadoAnaliseImportacao {
  const avisos: string[] = [];
  const linhas = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\t+/g, "   ").trim())
    .filter((l) => l.length >= 3);

  const itens: PeixeImportadoDraft[] = [];

  for (const linhaOriginal of linhas) {
    const normLinha = normalizarTexto(linhaOriginal);
    if (
      /^(peixe|especie|nome|produto|tabela|catalogo|lista|preco|valor)\b/.test(
        normLinha
      ) &&
      !/\d+[,\.]\d{2}/.test(linhaOriginal)
    ) {
      continue;
    }

    if (isIgnoredRow(normLinha)) continue;

    const priceRegex =
      /(?:R\s*[\$S5]\s*\d{1,3}(?:\.\d{3})*(?:[,\.]\d{2})?|R\s*[\$S5]\s*\d+(?:[,\.][0-9Oo]{2})?|\b\d{1,3}(?:\.\d{3})*,\d{2}\b|\b\d{1,4}\.\d{2}\b)/gi;

    const matches = Array.from(linhaOriginal.matchAll(priceRegex));
    if (matches.length === 0) continue;

    let matchEscolhido: RegExpMatchArray | null = null;
    let precoValido: number | null = null;

    for (const m of matches) {
      const p = parsePrecoBR(m[0]);
      if (p !== null) {
        matchEscolhido = m;
        precoValido = p;
        break;
      }
    }

    if (
      !matchEscolhido ||
      precoValido === null ||
      matchEscolhido.index === undefined
    ) {
      continue;
    }

    const antesPreco = linhaOriginal.slice(0, matchEscolhido.index).trim();
    const depoisPreco = linhaOriginal
      .slice(matchEscolhido.index + matchEscolhido[0].length)
      .trim();

    if (!antesPreco || !/[a-zA-ZÀ-ÿ]{2,}/.test(antesPreco)) {
      continue;
    }

    const nomeLimpo = limparNomePeixe(
      antesPreco
        .replace(/^[\d\)\.\-\•\*\|]+\s+/, "")
        .replace(/[\|\-–—:\.·•]+$/g, "")
    );

    if (nomeLimpo.length < 2 || isIgnoredRow(normalizarTexto(nomeLimpo))) {
      continue;
    }

    const dispDepois = normalizarTexto(depoisPreco);
    const disponivel = !(
      dispDepois.includes("indisponivel") || dispDepois.includes("esgotado")
    );

    itens.push({
      nome: nomeLimpo,
      preco: precoValido,
      disponivel,
    });
  }

  if (itens.length === 0) {
    avisos.push(
      "Não foi possível identificar linhas com nome e valor na imagem. Tente uma imagem mais nítida ou adicione os itens manualmente."
    );
  }

  return { itens, avisos };
}
