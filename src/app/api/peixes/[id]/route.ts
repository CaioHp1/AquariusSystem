import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { peixeUpdateSchema, roundMoney } from "@/lib/validators";

function parseId(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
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
    return NextResponse.json({ error: "ID de peixe inválido." }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = peixeUpdateSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados inválidos para atualização.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const existente = await prisma.peixe.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { error: "Peixe não encontrado." },
        { status: 404 }
      );
    }

    const data = parsed.data;
    const peixe = await prisma.peixe.update({
      where: { id },
      data: {
        ...(data.nome !== undefined ? { nome: data.nome } : {}),
        ...(data.preco !== undefined ? { preco: roundMoney(data.preco) } : {}),
        ...(data.imagemUrl !== undefined ? { imagemUrl: data.imagemUrl } : {}),
        ...(data.disponivel !== undefined
          ? { disponivel: data.disponivel }
          : {}),
      },
      select: {
        id: true,
        nome: true,
        preco: true,
        imagemUrl: true,
        disponivel: true,
        atualizadoEm: true,
      },
    });

    return NextResponse.json({ peixe });
  } catch (error) {
    console.error("Erro ao atualizar peixe:", error);
    return NextResponse.json(
      { error: "Erro interno ao atualizar peixe." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "ID de peixe inválido." }, { status: 400 });
  }

  try {
    const existente = await prisma.peixe.findUnique({
      where: { id },
      include: { _count: { select: { itensPedido: true } } },
    });

    if (!existente) {
      return NextResponse.json(
        { error: "Peixe não encontrado." },
        { status: 404 }
      );
    }

    if (existente._count.itensPedido > 0) {
      const desativado = await prisma.peixe.update({
        where: { id },
        data: { disponivel: false },
        select: {
          id: true,
          nome: true,
          preco: true,
          imagemUrl: true,
          disponivel: true,
          atualizadoEm: true,
        },
      });
      return NextResponse.json({
        action: "deactivated",
        message:
          "Este peixe já possui pedidos vinculados e foi marcado como indisponível para preservar o histórico.",
        peixe: desativado,
      });
    }

    await prisma.peixe.delete({ where: { id } });
    return NextResponse.json({
      action: "deleted",
      message: "Peixe removido com sucesso.",
    });
  } catch (error) {
    console.error("Erro ao remover peixe:", error);
    return NextResponse.json(
      { error: "Erro interno ao remover peixe." },
      { status: 500 }
    );
  }
}
