import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { gerarTokenExclusivo } from "@/lib/pricing";
import { linkCatalogoSchema, roundMoney } from "@/lib/validators";

function parseExpiraEm(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  // Se vier formato YYYY-MM-DD, considera fim do dia local (23:59:59)
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T23:59:59`)
    : new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export async function GET() {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  try {
    const links = await prisma.linkCatalogo.findMany({
      orderBy: { criadoEm: "desc" },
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

    return NextResponse.json({ links });
  } catch (error) {
    console.error("Erro ao listar links:", error);
    return NextResponse.json(
      { error: "Erro ao carregar links exclusivos." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    const parsed = linkCatalogoSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados do link inválidos.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const data = parsed.data;
    const token =
      data.token ?? gerarTokenExclusivo(data.nomeReferencia || data.titulo);

    const duplicado = await prisma.linkCatalogo.findUnique({
      where: { token },
    });
    if (duplicado) {
      return NextResponse.json(
        {
          error:
            "Já existe um link com este código. Escolha outro código ou deixe em branco para gerar automaticamente.",
        },
        { status: 409 }
      );
    }

    // Deduplica peixes selecionados
    const peixesMap = new Map<number, number | null>();
    for (const item of data.peixes) {
      peixesMap.set(
        item.peixeId,
        item.precoEspecial !== null ? roundMoney(item.precoEspecial) : null
      );
    }

    const peixeIds = Array.from(peixesMap.keys());
    if (peixeIds.length > 0) {
      const encontrados = await prisma.peixe.count({
        where: { id: { in: peixeIds } },
      });
      if (encontrados !== peixeIds.length) {
        return NextResponse.json(
          { error: "Um ou mais peixes selecionados não foram encontrados." },
          { status: 400 }
        );
      }
    }

    const expiraEm = parseExpiraEm(data.expiraEm);

    const link = await prisma.linkCatalogo.create({
      data: {
        token,
        titulo: data.titulo,
        nomeReferencia: data.nomeReferencia,
        mensagemBoasVindas: data.mensagemBoasVindas,
        descontoPercentual: roundMoney(data.descontoPercentual),
        mostrarTodos: data.mostrarTodos,
        ativo: data.ativo,
        expiraEm,
        peixes: {
          create: Array.from(peixesMap.entries()).map(
            ([peixeId, precoEspecial]) => ({
              peixeId,
              precoEspecial,
            })
          ),
        },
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

    return NextResponse.json({ link }, { status: 201 });
  } catch (error) {
    console.error("Erro ao criar link exclusivo:", error);
    return NextResponse.json(
      { error: "Erro interno ao criar link exclusivo." },
      { status: 500 }
    );
  }
}
