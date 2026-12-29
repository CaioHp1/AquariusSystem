import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { peixeSchema, roundMoney } from "@/lib/validators";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const busca = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const disponibilidade = searchParams.get("disponibilidade") ?? "todos";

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

    const filtrados = peixes.filter((peixe) => {
      const matchBusca = !busca || peixe.nome.toLowerCase().includes(busca);
      if (!matchBusca) return false;

      if (disponibilidade === "disponiveis") return peixe.disponivel;
      if (disponibilidade === "indisponiveis") return !peixe.disponivel;
      return true;
    });

    return NextResponse.json({ peixes: filtrados });
  } catch (error) {
    console.error("Erro ao listar peixes:", error);
    return NextResponse.json(
      { error: "Erro ao carregar catálogo de peixes." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    const parsed = peixeSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados do peixe inválidos.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const data = parsed.data;
    const peixe = await prisma.peixe.create({
      data: {
        nome: data.nome,
        nomeCientifico: null,
        tamanho: "",
        preco: roundMoney(data.preco),
        estoque: 0,
        imagemUrl: data.imagemUrl ?? null,
        disponivel: data.disponivel,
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

    return NextResponse.json({ peixe }, { status: 201 });
  } catch (error) {
    console.error("Erro ao cadastrar peixe:", error);
    return NextResponse.json(
      { error: "Erro interno ao cadastrar peixe." },
      { status: 500 }
    );
  }
}
