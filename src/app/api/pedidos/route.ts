import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { notificarNovoPedido } from "@/lib/email";
import { notificarNovoPedidoWhatsApp } from "@/lib/whatsapp";
import { criarPedidoSchema, roundMoney } from "@/lib/validators";

class OrderBusinessError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.response) return auth.response;

  try {
    const where =
      auth.user.perfil === "ADMIN" ? {} : { usuarioId: auth.user.id };

    const pedidos = await prisma.pedido.findMany({
      where,
      orderBy: { criadoEm: "desc" },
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

    return NextResponse.json({ pedidos });
  } catch (error) {
    console.error("Erro ao listar pedidos:", error);
    return NextResponse.json(
      { error: "Erro ao carregar pedidos." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("CLIENTE");
  if (auth.response) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    const parsed = criarPedidoSchema.safeParse(body);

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
      const peixes = await tx.peixe.findMany({
        where: { id: { in: peixeIds } },
      });

      const mapaPeixes = new Map(peixes.map((p) => [p.id, p]));

      let valorTotal = 0;
      const itensParaCriar: Array<{
        peixeId: number;
        quantidade: number;
        precoOriginal: number;
        precoUnitario: number;
      }> = [];

      for (const [peixeId, quantidade] of quantidadesPorPeixe.entries()) {
        if (quantidade <= 0) {
          throw new OrderBusinessError(
            "A quantidade de cada item deve ser maior que zero."
          );
        }

        const peixe = mapaPeixes.get(peixeId);
        if (!peixe) {
          throw new OrderBusinessError(
            "Um dos peixes selecionados não existe mais no catálogo.",
            404
          );
        }

        if (!peixe.disponivel) {
          throw new OrderBusinessError(
            `O peixe "${peixe.nome}" está indisponível no momento.`
          );
        }

        const precoUnitario = roundMoney(peixe.preco);
        valorTotal = roundMoney(valorTotal + precoUnitario * quantidade);

        itensParaCriar.push({
          peixeId: peixe.id,
          quantidade,
          precoOriginal: precoUnitario,
          precoUnitario,
        });
      }

      return tx.pedido.create({
        data: {
          usuarioId: auth.user.id,
          nomeCliente: parsed.data.nomeCliente || auth.user.nome,
          contatoCliente: parsed.data.contatoCliente ?? null,
          status: "PENDENTE",
          descontoPercentual: 0,
          valorOriginal: valorTotal,
          valorTotal,
          observacao: parsed.data.observacao,
          itens: {
            create: itensParaCriar,
          },
        },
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

    await Promise.allSettled([
      notificarNovoPedido(pedidoCriado),
      notificarNovoPedidoWhatsApp(pedidoCriado),
    ]);

    return NextResponse.json({ pedido: pedidoCriado }, { status: 201 });
  } catch (error) {
    if (error instanceof OrderBusinessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Erro ao criar pedido:", error);
    return NextResponse.json(
      { error: "Erro interno ao finalizar pedido." },
      { status: 500 }
    );
  }
}
