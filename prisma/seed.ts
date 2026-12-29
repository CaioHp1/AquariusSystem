import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Iniciando seed do banco Aquarius Piscicultura...");

  const [adminHash, clienteHash, inativoHash] = await Promise.all([
    bcrypt.hash("Admin@123", 10),
    bcrypt.hash("Cliente@123", 10),
    bcrypt.hash("Inativo@123", 10),
  ]);

  // Em produção, não sobrescreve usuários existentes (apenas cria na primeira vez)
  await prisma.usuario.upsert({
    where: { email: "admin@aquarius.com" },
    update: {},
    create: {
      nome: "Administrador Aquarius Piscicultura",
      email: "admin@aquarius.com",
      senhaHash: adminHash,
      perfil: "ADMIN",
      ativo: true,
    },
  });

  await prisma.usuario.upsert({
    where: { email: "cliente@aquarius.com" },
    update: {},
    create: {
      nome: "Marina Silva",
      email: "cliente@aquarius.com",
      senhaHash: clienteHash,
      perfil: "CLIENTE",
      ativo: true,
    },
  });

  await prisma.usuario.upsert({
    where: { email: "inativo@aquarius.com" },
    update: {},
    create: {
      nome: "Carlos Souza (Bloqueado)",
      email: "inativo@aquarius.com",
      senhaHash: inativoHash,
      perfil: "CLIENTE",
      ativo: false,
    },
  });

  const peixesIniciais = [
    { nome: "AURATUS AZUL MD", tamanho: "", preco: 6.0, disponivel: true },
    { nome: "AURATUS AZUL GR", tamanho: "", preco: 15.0, disponivel: true },
    { nome: "SOCOLOFI AZUL", tamanho: "", preco: 2.5, disponivel: true },
    { nome: "ZEBRA LARANJA 5 A 6 CM", tamanho: "", preco: 6.0, disponivel: true },
    { nome: "TETRA NEON NEGRO", tamanho: "", preco: 2.8, disponivel: true },
    { nome: "BETA MACHO", tamanho: "", preco: 5.0, disponivel: true },
    { nome: "GUPPY COBRA CASAL", tamanho: "", preco: 2.5, disponivel: true },
    { nome: "ACARA PLATINO", tamanho: "", preco: 4.0, disponivel: true },
  ];

  const existentes = await prisma.peixe.count();
  if (existentes === 0) {
    await prisma.peixe.createMany({ data: peixesIniciais });
    console.log(`${peixesIniciais.length} peixes ornamentais cadastrados.`);
  } else {
    console.log(
      `Catálogo já possui ${existentes} peixes; mantendo registros existentes.`
    );
  }

  // Link de exemplo inicial (só cria se não existir)
  await prisma.linkCatalogo.upsert({
    where: { token: "catalogo" },
    update: {},
    create: {
      token: "catalogo",
      titulo: "Catálogo de Peixes Ornamentais",
      nomeReferencia: "Catálogo Geral",
      mensagemBoasVindas:
        "Confira os peixes disponíveis e informe as quantidades desejadas.",
      descontoPercentual: 0,
      mostrarTodos: true,
      ativo: true,
    },
  });

  console.log("Seed concluído com sucesso!");
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
