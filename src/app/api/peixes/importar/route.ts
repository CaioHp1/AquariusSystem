import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { peixeSchema, roundMoney } from "@/lib/validators";
import { normalizarTexto } from "@/lib/importParser";

const importarPeixesSchema = z.object({
  atualizarExistentes: z.boolean().default(true),
  itens: z
    .array(peixeSchema)
    .min(1, "Selecione pelo menos um peixe para importar.")
    .max(500, "É possível importar no máximo 500 peixes por vez."),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    const parsed = importarPeixesSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue
        ? `${firstIssue.message}`
        : "Dados de importação inválidos.";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const { atualizarExistentes, itens } = parsed.data;

    const existentes = await prisma.peixe.findMany({
      select: { id: true, nome: true },
    });
    const mapaExistentes = new Map(
      existentes.map((p) => [normalizarTexto(p.nome), p.id])
    );

    const paraCriar: Array<{
      nome: string;
      nomeCientifico: null;
      tamanho: string;
      preco: number;
      estoque: number;
      imagemUrl: string | null;
      disponivel: boolean;
    }> = [];

    const paraAtualizarMap = new Map<
      number,
      {
        id: number;
        nome: string;
        preco: number;
        disponivel: boolean;
      }
    >();

    const novosPorChave = new Map<string, number>();

    for (const item of itens) {
      const chave = normalizarTexto(item.nome);
      const idExistente = atualizarExistentes
        ? mapaExistentes.get(chave)
        : undefined;

      if (idExistente !== undefined) {
        paraAtualizarMap.set(idExistente, {
          id: idExistente,
          nome: item.nome,
          preco: roundMoney(item.preco),
          disponivel: item.disponivel,
        });
      } else {
        const novoRegistro = {
          nome: item.nome,
          nomeCientifico: null,
          tamanho: "",
          preco: roundMoney(item.preco),
          estoque: 0,
          imagemUrl: item.imagemUrl ?? null,
          disponivel: item.disponivel,
        };

        if (atualizarExistentes && novosPorChave.has(chave)) {
          const idx = novosPorChave.get(chave)!;
          paraCriar[idx] = novoRegistro;
        } else {
          novosPorChave.set(chave, paraCriar.length);
          paraCriar.push(novoRegistro);
        }
      }
    }

    const paraAtualizar = Array.from(paraAtualizarMap.values());

    await prisma.$transaction(
      async (tx) => {
        // Insere todos os peixes novos em uma única query SQL (instantâneo no Neon)
        if (paraCriar.length > 0) {
          await tx.peixe.createMany({ data: paraCriar });
        }

        // Atualiza existentes em pequenos lotes paralelos
        const BATCH_SIZE = 15;
        for (let i = 0; i < paraAtualizar.length; i += BATCH_SIZE) {
          const lote = paraAtualizar.slice(i, i + BATCH_SIZE);
          await Promise.all(
            lote.map((item) =>
              tx.peixe.update({
                where: { id: item.id },
                data: {
                  nome: item.nome,
                  preco: item.preco,
                  disponivel: item.disponivel,
                },
              })
            )
          );
        }
      },
      { maxWait: 15000, timeout: 45000 }
    );

    const peixes = await prisma.peixe.findMany({
      orderBy: [{ disponivel: "desc" }, { nome: "asc" }],
      select: {
        id: true,
        nome: true,
        preco: true,
        imagemUrl: true,
        disponivel: true,
        atualizadoEm: true,
      },
    });

    return NextResponse.json(
      {
        criados: paraCriar.length,
        atualizados: paraAtualizar.length,
        peixes,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro ao importar peixes:", error);
    return NextResponse.json(
      { error: "Erro interno ao salvar os peixes importados." },
      { status: 500 }
    );
  }
}
