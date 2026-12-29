import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { attachSessionCookie } from "@/lib/auth";
import { signSessionToken, type PerfilUsuario } from "@/lib/session";
import { loginSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "Dados de login inválidos.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { email, senha } = parsed.data;

    const usuario = await prisma.usuario.findUnique({
      where: { email },
    });

    if (!usuario) {
      return NextResponse.json(
        { error: "E-mail ou senha inválidos." },
        { status: 401 }
      );
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senhaHash);
    if (!senhaValida) {
      return NextResponse.json(
        { error: "E-mail ou senha inválidos." },
        { status: 401 }
      );
    }

    if (!usuario.ativo) {
      return NextResponse.json(
        {
          error:
            "Usuário sem permissão de acesso. Sua conta está inativa — entre em contato com o administrador.",
        },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      userId: usuario.id,
      perfil: usuario.perfil as PerfilUsuario,
    });

    const response = NextResponse.json({
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        ativo: usuario.ativo,
      },
    });

    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    console.error("Erro no login:", error);
    return NextResponse.json(
      { error: "Erro interno ao realizar login." },
      { status: 500 }
    );
  }
}
