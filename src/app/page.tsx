import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { CatalogoClient } from "@/components/CatalogoClient";
import type { PeixeDTO } from "@/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { user, reason } = await getSessionUser();

  if (!user) {
    redirect(reason === "inactive" ? "/login?erro=desativado" : "/login");
  }

  const peixesDb = await prisma.peixe.findMany({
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

  const initialPeixes: PeixeDTO[] = peixesDb.map((p) => ({
    id: p.id,
    nome: p.nome,
    preco: p.preco,
    imagemUrl: p.imagemUrl,
    disponivel: p.disponivel,
    atualizadoEm: p.atualizadoEm.toISOString(),
  }));

  return <CatalogoClient usuario={user} initialPeixes={initialPeixes} />;
}
