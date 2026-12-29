import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  enviarEmailTeste,
  getProvedorEmail,
  resolverDestinatariosAdmin,
} from "@/lib/email";

export async function GET() {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const provedor = getProvedorEmail();
  const destinatarios = await resolverDestinatariosAdmin();

  return NextResponse.json({
    configurado: Boolean(provedor && destinatarios.length > 0),
    provedor,
    destinatarios,
  });
}

export async function POST() {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const resultado = await enviarEmailTeste();

  if (!resultado.ok) {
    return NextResponse.json(
      {
        error:
          resultado.error ||
          "Não foi possível enviar o e-mail de teste. Verifique as variáveis SMTP ou RESEND.",
        provedor: resultado.provider,
        destinatarios: resultado.destinatarios,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    provedor: resultado.provider,
    destinatarios: resultado.destinatarios,
    message: `E-mail de teste enviado para: ${resultado.destinatarios.join(", ")}`,
  });
}
