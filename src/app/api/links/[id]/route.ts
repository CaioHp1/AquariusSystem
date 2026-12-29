import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { linkCatalogoUpdateSchema, roundMoney } from "@/lib/validators";

function parseId(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseExpiraEm(raw: string | null): Date | null {
  if (!raw) return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T23:59:59`)
    : new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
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
    return NextResponse.json({ error: "ID de link inválido." }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = linkCatalogoUpdateSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados inválidos para atualização.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const existente = await prisma.linkCatalogo.findUnique({
      where: { id },
      include: { peixes: true },
    });

    if (!existente) {
      return NextResponse.json(
        { error: "Link não encontrado." },
        { status: 404 }
      );
    }

    const data = parsed.data;

    if (data.token && data.token !== existente.token) {
      const duplicado = await prisma.linkCatalogo.findUnique({
        where: { token: data.token },
      });
      if (duplicado) {
        return NextResponse.json(
          { error: "Já existe outro link utilizando este código." },
          { status: 409 }
        );
      }
    }

    const finalMostrarTodos = data.mostrarTodos ?? existente.mostrarTodos;
    const finalPeixesCount =
      data.peixes !== undefined ? data.peixes.length : existente.peixes.length;

    if (!finalMostrarTodos && finalPeixesCount === 0) {
      return NextResponse.json(
        {
          error:
            "Selecione pelo menos um peixe ou ative a opção de exibir todo o catálogo.",
        },
        { status: 400 }
      );
    }

    const link = await prisma.$transaction(async (tx) => {
      if (data.peixes !== undefined) {
        const peixesMap = new Map<number, number | null>();
        for (const item of data.peixes) {
          peixesMap.set(
            item.peixeId,
            item.precoEspecial !== null ? roundMoney(item.precoEspecial) : null
          );
        }

        await tx.linkPeixe.deleteMany({ where: { linkCatalogoId: id } });
        if (peixesMap.size > 0) {
          await tx.linkPeixe.createMany({
            data: Array.from(peixesMap.entries()).map(
              ([peixeId, precoEspecial]) => ({
                linkCatalogoId: id,
                peixeId,
                precoEspecial,
              })
            ),
          });
        }
      }

      return tx.linkCatalogo.update({
        where: { id },
        data: {
          ...(data.titulo !== undefined ? { titulo: data.titulo } : {}),
          ...(data.token !== undefined ? { token: data.token } : {}),
          ...(data.nomeReferencia !== undefined
            ? { nomeReferencia: data.nomeReferencia }
            : {}),
          ...(data.mensagemBoasVindas !== undefined
            ? { mensagemBoasVindas: data.mensagemBoasVindas }
            : {}),
          ...(data.descontoPercentual !== undefined
            ? { descontoPercentual: roundMoney(data.descontoPercentual) }
            : {}),
          ...(data.mostrarTodos !== undefined
            ? { mostrarTodos: data.mostrarTodos }
            : {}),
          ...(data.ativo !== undefined ? { ativo: data.ativo } : {}),
          ...(data.expiraEm !== undefined
            ? { expiraEm: parseExpiraEm(data.expiraEm) }
            : {}),
        },
        include: {
          peixes: {
            include: {
              peixe: {
                select: {
                  id: true,
                  nome: true,
                  preco: true,
                },
              },
            },
          },
          _count: {
            select: { pedidos: true },
          },
        },
      });
    });

    return NextResponse.json({ link });
  } catch (error) {
    console.error("Erro ao atualizar link:", error);
    return NextResponse.json(
      { error: "Erro interno ao atualizar link." },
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
    return NextResponse.json({ error: "ID de link inválido." }, { status: 400 });
  }

  try {
    const existente = await prisma.linkCatalogo.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { error: "Link não encontrado." },
        { status: 404 }
      );
    }

    await prisma.linkCatalogo.delete({ where: { id } });
    return NextResponse.json({ message: "Link removido com sucesso." });
  } catch (error) {
    console.error("Erro ao remover link:", error);
    return NextResponse.json(
      { error: "Erro interno ao remover link." },
      { status: 500 }
    );
  }
}
