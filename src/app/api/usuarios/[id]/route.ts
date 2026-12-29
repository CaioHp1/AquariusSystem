import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { atualizarUsuarioSchema } from "@/lib/validators";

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
    return NextResponse.json(
      { error: "ID de usuário inválido." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = atualizarUsuarioSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados inválidos para atualização.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const data = parsed.data;

    if (id === auth.user.id) {
      if (data.ativo === false) {
        return NextResponse.json(
          { error: "Você não pode revogar a própria permissão de acesso." },
          { status: 400 }
        );
      }
      if (data.perfil === "CLIENTE") {
        return NextResponse.json(
          { error: "Você não pode remover o próprio perfil de administrador." },
          { status: 400 }
        );
      }
    }

    const existente = await prisma.usuario.findUnique({ where: { id } });
    if (!existente) {
      return NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 }
      );
    }

    if (data.email && data.email !== existente.email) {
      const emUso = await prisma.usuario.findUnique({
        where: { email: data.email },
      });
      if (emUso) {
        return NextResponse.json(
          { error: "Já existe outro usuário cadastrado com este e-mail." },
          { status: 409 }
        );
      }
    }

    const updateData: {
      ativo?: boolean;
      perfil?: string;
      nome?: string;
      email?: string;
      senhaHash?: string;
    } = {};

    if (data.ativo !== undefined) updateData.ativo = data.ativo;
    if (data.perfil !== undefined) updateData.perfil = data.perfil;
    if (data.nome !== undefined) updateData.nome = data.nome;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.senha !== undefined) {
      updateData.senhaHash = await bcrypt.hash(data.senha, 10);
    }

    const usuario = await prisma.usuario.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        nome: true,
        email: true,
        perfil: true,
        ativo: true,
        criadoEm: true,
      },
    });

    return NextResponse.json({ usuario });
  } catch (error) {
    console.error("Erro ao atualizar usuário:", error);
    return NextResponse.json(
      { error: "Erro interno ao atualizar usuário." },
      { status: 500 }
    );
  }
}
