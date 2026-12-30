import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  enviarWhatsAppTeste,
  getProvedorWhatsApp,
  getTelefoneWhatsAppMascarado,
} from "@/lib/whatsapp";

export async function GET() {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const provedor = getProvedorWhatsApp();
  const telefone = getTelefoneWhatsAppMascarado();

  return NextResponse.json({
    configurado: Boolean(provedor),
    provedor,
    telefone,
  });
}

export async function POST() {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const resultado = await enviarWhatsAppTeste();

  if (!resultado.ok) {
    return NextResponse.json(
      {
        error:
          resultado.error ||
          "Não foi possível enviar a mensagem de teste no WhatsApp.",
        provedor: resultado.provider,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    provedor: resultado.provider,
    message: "Mensagem de teste enviada para o seu WhatsApp!",
  });
}
