import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calcularPrecoComDesconto, isLinkExpirado } from "@/lib/pricing";
import { notificarNovoPedido } from "@/lib/email";
import { notificarNovoPedidoWhatsApp } from "@/lib/whatsapp";
import { encodePedidoRef } from "@/lib/orderRef";
import { criarPedidoPublicoSchema, roundMoney } from "@/lib/validators";

class PublicOrderError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cleanToken = token.trim().toLowerCase();

  try {
    const body = await request.json().catch(() => null);
    const parsed = criarPedidoPublicoSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados do pedido inválidos.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const quantidadesPorPeixe = new Map<number, number>();
    for (const item of parsed.data.itens) {
      quantidadesPorPeixe.set(
        item.peixeId,
        (quantidadesPorPeixe.get(item.peixeId) ?? 0) + item.quantidade
      );
    }

    const peixeIds = Array.from(quantidadesPorPeixe.keys());

    const pedidoCriado = await prisma.$transaction(async (tx) => {
      const link = await tx.linkCatalogo.findUnique({
        where: { token: cleanToken },
        include: { peixes: true },
      });

      if (!link) {
        throw new PublicOrderError("Catálogo não encontrado.", 404);
      }

      if (!link.ativo || isLinkExpirado(link.expiraEm)) {
        throw new PublicOrderError(
          "Este link não está mais ativo ou expirou.",
          410
        );
      }

      const mapaLinkPeixes = new Map(
        link.peixes.map((lp) => [lp.peixeId, lp.precoEspecial])
      );

      if (!link.mostrarTodos) {
        for (const peixeId of peixeIds) {
          if (!mapaLinkPeixes.has(peixeId)) {
            throw new PublicOrderError(
              "Um dos itens selecionados não faz parte deste catálogo.",
              403
            );
          }
        }
      }

      const peixes = await tx.peixe.findMany({
        where: { id: { in: peixeIds } },
      });
      const mapaPeixes = new Map(peixes.map((p) => [p.id, p]));

      let valorOriginalTotal = 0;
      let valorFinalTotal = 0;

      const itensParaCriar: Array<{
        peixeId: number;
        quantidade: number;
        precoOriginal: number;
        precoUnitario: number;
      }> = [];

      for (const [peixeId, quantidade] of quantidadesPorPeixe.entries()) {
        if (quantidade <= 0) {
          throw new PublicOrderError(
            "A quantidade de cada item deve ser maior que zero."
          );
        }

        const peixe = mapaPeixes.get(peixeId);
        if (!peixe) {
          throw new PublicOrderError(
            "Um dos peixes selecionados não existe mais no catálogo.",
            404
          );
        }

        if (!peixe.disponivel) {
          throw new PublicOrderError(
            `O peixe "${peixe.nome}" está indisponível no momento.`
          );
        }

        const precoEspecial = mapaLinkPeixes.get(peixe.id) ?? null;
        const precos = calcularPrecoComDesconto(
          peixe.preco,
          link.descontoPercentual,
          precoEspecial
        );

        valorOriginalTotal = roundMoney(
          valorOriginalTotal + precos.precoOriginal * quantidade
        );
        valorFinalTotal = roundMoney(
          valorFinalTotal + precos.precoFinal * quantidade
        );

        itensParaCriar.push({
          peixeId: peixe.id,
          quantidade,
          precoOriginal: precos.precoOriginal,
          precoUnitario: precos.precoFinal,
        });
      }

      return tx.pedido.create({
        data: {
          usuarioId: null,
          linkCatalogoId: link.id,
          nomeCliente: parsed.data.nomeCliente,
          contatoCliente: parsed.data.contatoCliente,
          status: "PENDENTE",
          descontoPercentual: link.descontoPercentual,
          valorOriginal: valorOriginalTotal,
          valorTotal: valorFinalTotal,
          observacao: parsed.data.observacao,
          itens: {
            create: itensParaCriar,
          },
        },
        include: {
          linkCatalogo: {
            select: {
              titulo: true,
              nomeReferencia: true,
            },
          },
          itens: {
            include: {
              peixe: {
                select: {
                  id: true,
                  nome: true,
                },
              },
            },
          },
        },
      });
    });

    await Promise.allSettled([
      notificarNovoPedido(pedidoCriado),
      notificarNovoPedidoWhatsApp(pedidoCriado),
    ]);

    return NextResponse.json(
      {
        pedido: pedidoCriado,
        pedidoRef: encodePedidoRef(pedidoCriado.id),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof PublicOrderError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Erro ao criar pedido via link:", error);
    return NextResponse.json(
      { error: "Erro interno ao finalizar pedido." },
      { status: 500 }
    );
  }
}
