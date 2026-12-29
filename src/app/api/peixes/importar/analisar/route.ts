import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireApiAuth } from "@/lib/auth";
import {
  limparNomePeixe,
  parsePrecoBR,
  parseRowsParaPeixes,
  type PeixeImportadoDraft,
} from "@/lib/importParser";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const SPREADSHEET_EXTS = [".xlsx", ".xls", ".csv", ".ods"];
const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".webp"];

function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

async function extrairPeixesComGeminiVision(
  buffer: Buffer,
  mimeType: string
): Promise<PeixeImportadoDraft[] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const prompt = `Você é um extrator de tabelas de catálogo de peixes ornamentais.
Analise a imagem enviada e extraia TODOS os peixes que tenham valor/preço preenchido.
Retorne APENAS um JSON válido (sem markdown, sem explicações) no seguinte formato:
{
  "itens": [
    {
      "nome": "Nome completo do peixe exatamente como na tabela (incluindo tamanho/porte se estiver no nome)",
      "preco": 6.0,
      "disponivel": true
    }
  ]
}
Regras:
- "preco" deve ser número decimal positivo em reais (ex: 2.50, 15.00).
- Ignore linhas sem preço preenchido, cabeçalhos, títulos de seção, telefones, dados bancários e totais.`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini Vision HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned) as {
    itens?: Array<Record<string, unknown>>;
  };
  if (!Array.isArray(parsed.itens)) return [];

  const result: PeixeImportadoDraft[] = [];
  for (const raw of parsed.itens) {
    const nome = limparNomePeixe(String(raw.nome ?? ""));
    const preco = parsePrecoBR(raw.preco);
    if (nome.length < 2 || preco === null) continue;

    result.push({
      nome,
      preco,
      disponivel:
        typeof raw.disponivel === "boolean" ? raw.disponivel : true,
    });
  }

  return result;
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error:
            "Envie um arquivo Excel (.xlsx, .xls, .csv) ou imagem (.png, .jpg, .webp).",
        },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "O arquivo enviado está vazio." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "O arquivo ultrapassa o limite máximo de 10 MB." },
        { status: 400 }
      );
    }

    const ext = getFileExtension(file.name);
    const mime = file.type.toLowerCase();
    const isSpreadsheet =
      SPREADSHEET_EXTS.includes(ext) ||
      mime.includes("spreadsheet") ||
      mime.includes("excel") ||
      mime.includes("csv");
    const isImage = IMAGE_EXTS.includes(ext) || mime.startsWith("image/");

    if (!isSpreadsheet && !isImage) {
      return NextResponse.json(
        {
          error:
            "Formato não suportado. Envie planilhas (.xlsx, .xls, .csv) ou imagens (.png, .jpg, .jpeg, .webp).",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (isSpreadsheet) {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        return NextResponse.json(
          { error: "A planilha não possui abas válidas." },
          { status: 400 }
        );
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
      });

      const resultado = parseRowsParaPeixes(rows);
      return NextResponse.json({
        source: "spreadsheet",
        sheetName: firstSheetName,
        itens: resultado.itens,
        avisos: resultado.avisos,
      });
    }

    if (process.env.GEMINI_API_KEY) {
      try {
        const mimeType =
          mime && mime.startsWith("image/")
            ? mime
            : ext === ".png"
            ? "image/png"
            : ext === ".webp"
            ? "image/webp"
            : "image/jpeg";
        const itens = await extrairPeixesComGeminiVision(buffer, mimeType);
        if (itens) {
          return NextResponse.json({
            source: "vision_ai",
            itens,
            avisos:
              itens.length === 0
                ? ["Nenhum peixe com valor foi identificado na imagem."]
                : [],
          });
        }
      } catch (visionError) {
        console.warn(
          "Falha no Gemini Vision, usando fallback OCR local:",
          visionError
        );
      }
    }

    return NextResponse.json({
      source: "client_ocr",
      requiresClientOcr: true,
      itens: [],
      avisos: [],
    });
  } catch (error) {
    console.error("Erro ao analisar arquivo de importação:", error);
    return NextResponse.json(
      {
        error:
          "Erro ao ler o arquivo enviado. Verifique se não está corrompido.",
      },
      { status: 500 }
    );
  }
}
