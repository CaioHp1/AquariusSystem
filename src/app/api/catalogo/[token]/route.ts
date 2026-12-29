import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calcularPrecoComDesconto, isLinkExpirado } from "@/lib/pricing";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cleanToken = token.trim().toLowerCase();

  try {
    const link = await prisma.linkCatalogo.findUnique({
      where: { token: cleanToken },
      include: {
        peixes: {
          include: {
            peixe: true,
          },
        },
      },
    });

    if (!link) {
      return NextResponse.json(
        { error: "Catálogo não encontrado." },
        { status: 404 }
      );
    }

    if (!link.ativo || isLinkExpirado(link.expiraEm)) {
      return NextResponse.json(
        {
          error:
            "Este catálogo não está disponível no momento. Entre em contato com o vendedor para receber um link atualizado.",
        },
        { status: 410 }
      );
    }

    const precoEspecialPorPeixe = new Map<number, number | null>(
      link.peixes.map((lp) => [lp.peixeId, lp.precoEspecial])
    );

    const peixesBase = link.mostrarTodos
      ? await prisma.peixe.findMany({
          orderBy: [{ disponivel: "desc" }, { nome: "asc" }],
        })
      : link.peixes
          .map((lp) => lp.peixe)
          .sort((a, b) => {
            if (a.disponivel !== b.disponivel) return a.disponivel ? -1 : 1;
            return a.nome.localeCompare(b.nome, "pt-BR");
          });

    const peixes = peixesBase.map((p) => {
      const precoEspecial = precoEspecialPorPeixe.get(p.id) ?? null;
      const precos = calcularPrecoComDesconto(
        p.preco,
        link.descontoPercentual,
        precoEspecial
      );

      return {
        id: p.id,
        nome: p.nome,
        preco: precos.precoFinal,
        imagemUrl: p.imagemUrl,
        disponivel: p.disponivel,
      };
    });

    return NextResponse.json({
      link: {
        token: link.token,
        titulo: link.titulo,
        mensagemBoasVindas: link.mensagemBoasVindas,
        expiraEm: link.expiraEm ? link.expiraEm.toISOString() : null,
      },
      peixes,
    });
  } catch (error) {
    console.error("Erro ao carregar catálogo público:", error);
    return NextResponse.json(
      { error: "Erro interno ao carregar catálogo." },
      { status: 500 }
    );
  }
}
