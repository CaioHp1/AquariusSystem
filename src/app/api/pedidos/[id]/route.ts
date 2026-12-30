import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { notificarAtualizacaoPedido } from "@/lib/email";
import { formatCurrency } from "@/lib/format";
import {
  atualizarPedidoAdminSchema,
  roundMoney,
  type TipoDescontoAdmin,
} from "@/lib/validators";

function parseId(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

class OrderUpdateError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json(
      { error: "ID de pedido inválido." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = atualizarPedidoAdminSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados inválidos para o pedido.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const {
      status: novoStatus,
      descontoAdminTipo,
      descontoAdminValor,
      valorFrete,
      itens: itensEditados,
    } = parsed.data;

    const pedidoAtualizado = await prisma.$transaction(async (tx) => {
      const pedido = await tx.pedido.findUnique({
        where: { id },
        include: { itens: true },
      });

      if (!pedido) {
        throw new OrderUpdateError("Pedido não encontrado.", 404);
      }

      let itensAtuais = pedido.itens;

      // 1. Se o Admin editou/removeu itens do pedido
      if (itensEditados !== undefined) {
        const mapaExistentes = new Map(pedido.itens.map((i) => [i.id, i]));
        const idsMantidos = new Set<number>();

        for (const editItem of itensEditados) {
          if (!mapaExistentes.has(editItem.id)) {
            throw new OrderUpdateError(
              "Um dos itens informados não pertence a este pedido.",
              400
            );
          }
          idsMantidos.add(editItem.id);
        }

        const idsParaRemover = pedido.itens
          .filter((i) => !idsMantidos.has(i.id))
          .map((i) => i.id);

        if (idsParaRemover.length > 0) {
          await tx.itemPedido.deleteMany({
            where: {
              pedidoId: id,
              id: { in: idsParaRemover },
            },
          });
        }

        for (const editItem of itensEditados) {
          const original = mapaExistentes.get(editItem.id)!;
          if (original.quantidade !== editItem.quantidade) {
            await tx.itemPedido.update({
              where: { id: editItem.id },
              data: { quantidade: editItem.quantidade },
            });
          }
        }

        itensAtuais = await tx.itemPedido.findMany({
          where: { pedidoId: id },
        });
      }

      const updateData: {
        status?: string;
        descontoAdminTipo?: TipoDescontoAdmin;
        descontoAdminValor?: number;
        descontoAdminAplicado?: number;
        valorFrete?: number;
        valorOriginal?: number;
        valorTotal?: number;
      } = {};

      if (novoStatus !== undefined) {
        updateData.status = novoStatus;
      }

      // 2. Recalcula totais quando itens, desconto final ou frete forem alterados
      if (
        itensEditados !== undefined ||
        descontoAdminTipo !== undefined ||
        descontoAdminValor !== undefined ||
        valorFrete !== undefined
      ) {
        const valorOriginalRecalc = roundMoney(
          itensAtuais.reduce(
            (acc, item) => acc + item.quantidade * item.precoOriginal,
            0
          )
        );
        const subtotalItens = roundMoney(
          itensAtuais.reduce(
            (acc, item) => acc + item.quantidade * item.precoUnitario,
            0
          )
        );

        const tipoFinal: TipoDescontoAdmin =
          descontoAdminTipo ?? (pedido.descontoAdminTipo as TipoDescontoAdmin);
        const valorInformado = roundMoney(
          descontoAdminValor ?? pedido.descontoAdminValor ?? 0
        );
        const freteFinal = roundMoney(
          Math.max(0, valorFrete !== undefined ? valorFrete : pedido.valorFrete)
        );

        let descontoAplicado = 0;
        let descontoTipoSalvo: TipoDescontoAdmin = "NENHUM";
        let descontoValorSalvo = 0;

        if (tipoFinal === "PERCENTUAL" && valorInformado > 0) {
          const pct = Math.min(100, Math.max(0, valorInformado));
          descontoAplicado = roundMoney(subtotalItens * (pct / 100));
          descontoTipoSalvo = "PERCENTUAL";
          descontoValorSalvo = pct;
        } else if (tipoFinal === "FIXO" && valorInformado > 0) {
          descontoAplicado = roundMoney(
            Math.min(subtotalItens, Math.max(0, valorInformado))
          );
          descontoTipoSalvo = "FIXO";
          descontoValorSalvo = descontoAplicado;
        }

        updateData.valorOriginal = valorOriginalRecalc;
        updateData.descontoAdminTipo = descontoTipoSalvo;
        updateData.descontoAdminValor = descontoValorSalvo;
        updateData.descontoAdminAplicado = descontoAplicado;
        updateData.valorFrete = freteFinal;
        updateData.valorTotal = roundMoney(
          Math.max(0, subtotalItens - descontoAplicado + freteFinal)
        );
      }

      return tx.pedido.update({
        where: { id },
        data: updateData,
        include: {
          usuario: {
            select: {
              id: true,
              nome: true,
              email: true,
            },
          },
          linkCatalogo: {
            select: {
              id: true,
              token: true,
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

    const mudancas: string[] = [];
    if (novoStatus !== undefined) {
      mudancas.push(`Status alterado para ${novoStatus}`);
    }
    if (itensEditados !== undefined) {
      mudancas.push("Itens ou quantidades ajustados");
    }
    if (
      descontoAdminTipo !== undefined ||
      descontoAdminValor !== undefined
    ) {
      mudancas.push("Desconto final atualizado");
    }
    if (valorFrete !== undefined) {
      mudancas.push(
        valorFrete > 0
          ? `Frete definido em ${formatCurrency(valorFrete)}`
          : "Frete removido"
      );
    }

    await notificarAtualizacaoPedido(pedidoAtualizado, mudancas);

    return NextResponse.json({ pedido: pedidoAtualizado });
  } catch (error) {
    if (error instanceof OrderUpdateError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Erro ao atualizar pedido:", error);
    return NextResponse.json(
      { error: "Erro interno ao atualizar pedido." },
      { status: 500 }
    );
  }
}
