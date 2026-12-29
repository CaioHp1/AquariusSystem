import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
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

    const { status: novoStatus, descontoAdminTipo, descontoAdminValor } =
      parsed.data;

    const pedidoAtualizado = await prisma.$transaction(async (tx) => {
      const pedido = await tx.pedido.findUnique({
        where: { id },
        include: { itens: true },
      });

      if (!pedido) {
        throw new OrderUpdateError("Pedido não encontrado.", 404);
      }

      const updateData: {
        status?: string;
        descontoAdminTipo?: TipoDescontoAdmin;
        descontoAdminValor?: number;
        descontoAdminAplicado?: number;
        valorTotal?: number;
      } = {};

      if (novoStatus !== undefined) {
        updateData.status = novoStatus;
      }

      if (
        descontoAdminTipo !== undefined ||
        descontoAdminValor !== undefined
      ) {
        const subtotalItens = roundMoney(
          pedido.itens.reduce(
            (acc, item) => acc + item.quantidade * item.precoUnitario,
            0
          )
        );

        const tipoFinal: TipoDescontoAdmin =
          descontoAdminTipo ?? (pedido.descontoAdminTipo as TipoDescontoAdmin);
        const valorInformado = roundMoney(
          descontoAdminValor ?? pedido.descontoAdminValor ?? 0
        );

        if (tipoFinal === "NENHUM" || valorInformado <= 0) {
          updateData.descontoAdminTipo = "NENHUM";
          updateData.descontoAdminValor = 0;
          updateData.descontoAdminAplicado = 0;
          updateData.valorTotal = subtotalItens;
        } else if (tipoFinal === "PERCENTUAL") {
          const pct = Math.min(100, Math.max(0, valorInformado));
          const aplicado = roundMoney(subtotalItens * (pct / 100));
          updateData.descontoAdminTipo = "PERCENTUAL";
          updateData.descontoAdminValor = pct;
          updateData.descontoAdminAplicado = aplicado;
          updateData.valorTotal = roundMoney(
            Math.max(0, subtotalItens - aplicado)
          );
        } else {
          const aplicado = roundMoney(
            Math.min(subtotalItens, Math.max(0, valorInformado))
          );
          updateData.descontoAdminTipo = "FIXO";
          updateData.descontoAdminValor = aplicado;
          updateData.descontoAdminAplicado = aplicado;
          updateData.valorTotal = roundMoney(
            Math.max(0, subtotalItens - aplicado)
          );
        }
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
