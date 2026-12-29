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

    const resultado = await prisma.$transaction(async (tx) => {
      const existentes = await tx.peixe.findMany();
      const mapaExistentes = new Map(
        existentes.map((p) => [normalizarTexto(p.nome), p])
      );

      let criados = 0;
      let atualizados = 0;

      for (const item of itens) {
        const chave = normalizarTexto(item.nome);
        const encontrado = atualizarExistentes
          ? mapaExistentes.get(chave)
          : undefined;

        if (encontrado) {
          const atualizado = await tx.peixe.update({
            where: { id: encontrado.id },
            data: {
              nome: item.nome,
              preco: roundMoney(item.preco),
              disponivel: item.disponivel,
            },
          });
          mapaExistentes.set(chave, atualizado);
          atualizados++;
        } else {
          const criado = await tx.peixe.create({
            data: {
              nome: item.nome,
              nomeCientifico: null,
              tamanho: "",
              preco: roundMoney(item.preco),
              estoque: 0,
              disponivel: item.disponivel,
            },
          });
          mapaExistentes.set(chave, criado);
          criados++;
        }
      }

      const peixes = await tx.peixe.findMany({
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

      return { criados, atualizados, peixes };
    });

    return NextResponse.json(resultado, { status: 201 });
  } catch (error) {
    console.error("Erro ao importar peixes:", error);
    return NextResponse.json(
      { error: "Erro interno ao salvar os peixes importados." },
      { status: 500 }
    );
  }
}
