import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "aquarius_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 dias

export type PerfilUsuario = "ADMIN" | "CLIENTE";

export interface SessionTokenPayload {
  userId: number;
  perfil: PerfilUsuario;
}

function getSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "aquarius-system-fallback-secret-configure-env-in-production";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  payload: SessionTokenPayload
): Promise<string> {
  return new SignJWT({ perfil: payload.perfil })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(payload.userId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const userId = Number(payload.sub);
    const perfil = payload.perfil;
    if (
      !Number.isInteger(userId) ||
      userId <= 0 ||
      (perfil !== "ADMIN" && perfil !== "CLIENTE")
    ) {
      return null;
    }
    return { userId, perfil };
  } catch {
    return null;
  }
}
