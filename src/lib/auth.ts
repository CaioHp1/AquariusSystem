import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  verifySessionToken,
  type PerfilUsuario,
} from "@/lib/session";

export interface AuthenticatedUser {
  id: number;
  nome: string;
  email: string;
  perfil: PerfilUsuario;
  ativo: boolean;
}

export async function getSessionUser(): Promise<{
  user: AuthenticatedUser | null;
  reason?: "unauthenticated" | "inactive";
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return { user: null, reason: "unauthenticated" };
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    return { user: null, reason: "unauthenticated" };
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      nome: true,
      email: true,
      perfil: true,
      ativo: true,
    },
  });

  if (!usuario) {
    return { user: null, reason: "unauthenticated" };
  }

  if (!usuario.ativo) {
    return { user: null, reason: "inactive" };
  }

  return {
    user: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      perfil: usuario.perfil as PerfilUsuario,
      ativo: usuario.ativo,
    },
  };
}

export async function requireApiAuth(requiredRole?: PerfilUsuario): Promise<
  | { user: AuthenticatedUser; response?: never }
  | { user?: never; response: NextResponse }
> {
  const { user, reason } = await getSessionUser();

  if (!user) {
    if (reason === "inactive") {
      const response = NextResponse.json(
        { error: "Sua permissão de acesso foi desativada." },
        { status: 403 }
      );
      response.cookies.delete(SESSION_COOKIE_NAME);
      return { response };
    }
    return {
      response: NextResponse.json(
        { error: "Autenticação obrigatória." },
        { status: 401 }
      ),
    };
  }

  if (requiredRole && user.perfil !== requiredRole) {
    return {
      response: NextResponse.json(
        { error: "Você não tem permissão para realizar esta ação." },
        { status: 403 }
      ),
    };
  }

  return { user };
}

export function attachSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
