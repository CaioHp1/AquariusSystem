import { Lock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { calcularPrecoComDesconto, isLinkExpirado } from "@/lib/pricing";
import { PublicCatalogoClient } from "@/components/PublicCatalogoClient";
import type { LinkCatalogoPublicoDTO, PeixeCatalogoPublicoDTO } from "@/types";

export const dynamic = "force-dynamic";

export default async function PublicCatalogoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cleanToken = token.trim().toLowerCase();

  const link = await prisma.linkCatalogo.findUnique({
    where: { token: cleanToken },
    include: {
      peixes: {
        include: {
          peixe: true,
        },
      },
    },
  });

  if (!link || !link.ativo || isLinkExpirado(link.expiraEm)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-aqua-50 via-slate-50 to-cyan-100/50 px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-aqua-100 bg-white p-8 text-center shadow-xl shadow-aqua-950/5">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Catálogo indisponível
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Este link não está mais ativo ou expirou. Entre em contato com o
            vendedor para receber um novo acesso.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-aqua-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-aquarius.jpg"
              alt="Aquarius Piscicultura"
              className="h-7 w-7 rounded-full object-cover ring-1 ring-aqua-200"
            />
            Aquarius Piscicultura
          </div>
        </div>
      </main>
    );
  }

  const precoEspecialPorPeixe = new Map<number, number | null>(
    link.peixes.map((lp) => [lp.peixeId, lp.precoEspecial])
  );

  const peixesBase = link.mostrarTodos
    ? await prisma.peixe.findMany({
        orderBy: [{ disponivel: "desc" }, { nome: "asc" }],
      })
    : link.peixes
        .map((lp) => lp.peixe)
        .sort((a, b) => {
          if (a.disponivel !== b.disponivel) return a.disponivel ? -1 : 1;
          return a.nome.localeCompare(b.nome, "pt-BR");
        });

  const peixes: PeixeCatalogoPublicoDTO[] = peixesBase.map((p) => {
    const precoEspecial = precoEspecialPorPeixe.get(p.id) ?? null;
    const precos = calcularPrecoComDesconto(
      p.preco,
      link.descontoPercentual,
      precoEspecial
    );

    return {
      id: p.id,
      nome: p.nome,
      preco: precos.precoFinal,
      imagemUrl: p.imagemUrl,
      disponivel: p.disponivel,
    };
  });

  const linkPublico: LinkCatalogoPublicoDTO = {
    token: link.token,
    titulo: link.titulo,
    mensagemBoasVindas: link.mensagemBoasVindas,
    expiraEm: link.expiraEm ? link.expiraEm.toISOString() : null,
  };

  return <PublicCatalogoClient link={linkPublico} initialPeixes={peixes} />;
}
