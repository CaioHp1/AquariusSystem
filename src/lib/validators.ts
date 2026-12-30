import { z } from "zod";

export const STATUS_PEDIDO = [
  "PENDENTE",
  "CONFIRMADO",
  "ENTREGUE",
  "CANCELADO",
] as const;

export type StatusPedido = (typeof STATUS_PEDIDO)[number];

export const TIPO_DESCONTO_ADMIN = ["NENHUM", "PERCENTUAL", "FIXO"] as const;

export type TipoDescontoAdmin = (typeof TIPO_DESCONTO_ADMIN)[number];

export const loginSchema = z.object({
  email: z
    .string({ required_error: "Informe o e-mail." })
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido."),
  senha: z
    .string({ required_error: "Informe a senha." })
    .min(1, "Informe a senha."),
});

const imagemUrlSchema = z
  .string()
  .trim()
  .max(600000, "A imagem está muito grande. Tente outra foto.")
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) =>
      v === null ||
      /^https?:\/\/.+/i.test(v) ||
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(v),
    {
      message:
        "Imagem inválida. Envie uma foto PNG/JPG/WebP ou informe uma URL http(s).",
    }
  );

export const peixeSchema = z.object({
  nome: z
    .string({ required_error: "Nome do peixe é obrigatório." })
    .trim()
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(150, "Nome muito longo."),
  nomeCientifico: z
    .string()
    .trim()
    .max(150)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  tamanho: z
    .string()
    .trim()
    .max(80)
    .optional()
    .default(""),
  preco: z.coerce
    .number({ invalid_type_error: "Valor inválido." })
    .positive("O valor deve ser maior que zero.")
    .max(100000, "Valor acima do limite permitido."),
  estoque: z.coerce.number().int().min(0).optional().default(0),
  imagemUrl: imagemUrlSchema,
  disponivel: z.boolean().default(true),
});

export const peixeUpdateSchema = peixeSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Nenhum campo informado para atualização." }
);

const itemPedidoInputSchema = z.object({
  peixeId: z.coerce.number().int().positive("Peixe inválido."),
  quantidade: z.coerce
    .number()
    .int("A quantidade deve ser um número inteiro.")
    .positive("A quantidade deve ser maior que zero.")
    .max(100000, "Quantidade acima do limite permitido."),
});

export const criarPedidoSchema = z.object({
  nomeCliente: z
    .string()
    .trim()
    .min(2, "Informe seu nome (mínimo 2 caracteres).")
    .max(120, "Nome muito longo.")
    .optional(),
  contatoCliente: z
    .string()
    .trim()
    .max(60, "Contato muito longo.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  observacao: z
    .string()
    .trim()
    .max(500, "A observação deve ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  itens: z
    .array(itemPedidoInputSchema)
    .min(1, "Selecione pelo menos um peixe para finalizar o pedido."),
});

export const criarPedidoPublicoSchema = z.object({
  nomeCliente: z
    .string({ required_error: "Informe seu nome para registrar o pedido." })
    .trim()
    .min(2, "Informe seu nome completo (mínimo 2 caracteres).")
    .max(120, "Nome muito longo."),
  contatoCliente: z
    .string()
    .trim()
    .max(60, "Telefone/WhatsApp muito longo.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  observacao: z
    .string()
    .trim()
    .max(500, "A observação deve ter no máximo 500 caracteres.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  itens: z
    .array(itemPedidoInputSchema)
    .min(1, "Selecione pelo menos um peixe para finalizar o pedido."),
});

export const atualizarPedidoAdminSchema = z
  .object({
    status: z
      .enum(STATUS_PEDIDO, {
        errorMap: () => ({ message: "Status do pedido inválido." }),
      })
      .optional(),
    descontoAdminTipo: z.enum(TIPO_DESCONTO_ADMIN).optional(),
    descontoAdminValor: z.coerce
      .number({ invalid_type_error: "Valor de desconto inválido." })
      .min(0, "O desconto não pode ser negativo.")
      .max(100000, "Valor de desconto acima do limite.")
      .optional(),
    valorFrete: z.coerce
      .number({ invalid_type_error: "Valor de frete inválido." })
      .min(0, "O valor do frete não pode ser negativo.")
      .max(100000, "Valor de frete acima do limite.")
      .optional(),
    itens: z
      .array(
        z.object({
          id: z.coerce.number().int().positive("Item inválido."),
          quantidade: z.coerce
            .number()
            .int("A quantidade deve ser um número inteiro.")
            .positive("A quantidade deve ser maior que zero.")
            .max(100000, "Quantidade acima do limite permitido."),
        })
      )
      .min(
        1,
        "O pedido precisa manter pelo menos 1 peixe. Se quiser remover tudo, altere o status para Cancelado."
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.status === undefined &&
      data.descontoAdminTipo === undefined &&
      data.descontoAdminValor === undefined &&
      data.valorFrete === undefined &&
      data.itens === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe alguma alteração para atualizar o pedido.",
      });
    }
    if (
      data.descontoAdminTipo === "PERCENTUAL" &&
      data.descontoAdminValor !== undefined &&
      data.descontoAdminValor > 100
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "O desconto percentual não pode ultrapassar 100%.",
        path: ["descontoAdminValor"],
      });
    }
  });

export const linkPeixeItemSchema = z.object({
  peixeId: z.coerce.number().int().positive("Peixe inválido."),
  precoEspecial: z
    .union([
      z.coerce
        .number()
        .positive("Preço especial deve ser maior que zero.")
        .max(100000),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === undefined ? null : v)),
});

export const linkCatalogoSchema = z
  .object({
    titulo: z
      .string({ required_error: "Informe um título para o link." })
      .trim()
      .min(2, "O título deve ter pelo menos 2 caracteres.")
      .max(120, "Título muito longo."),
    token: z
      .string()
      .trim()
      .toLowerCase()
      .max(60, "Código do link muito longo.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    nomeReferencia: z
      .string()
      .trim()
      .max(120, "Nome de referência muito longo.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    mensagemBoasVindas: z
      .string()
      .trim()
      .max(300, "Mensagem muito longa.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    descontoPercentual: z.coerce
      .number({ invalid_type_error: "Desconto inválido." })
      .min(0, "O desconto não pode ser negativo.")
      .max(95, "O desconto máximo permitido é de 95%.")
      .default(0),
    mostrarTodos: z.boolean().default(true),
    ativo: z.boolean().default(true),
    expiraEm: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    peixes: z.array(linkPeixeItemSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (!data.mostrarTodos && data.peixes.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Selecione pelo menos um peixe ou ative a opção de exibir todo o catálogo.",
        path: ["peixes"],
      });
    }
    if (data.token && !/^[a-z0-9-]+$/.test(data.token)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "O código do link deve conter apenas letras minúsculas, números e hífen (-).",
        path: ["token"],
      });
    }
  });

export const linkCatalogoUpdateSchema = z
  .object({
    titulo: z.string().trim().min(2).max(120).optional(),
    token: z
      .string()
      .trim()
      .toLowerCase()
      .max(60)
      .regex(
        /^[a-z0-9-]+$/,
        "O código do link deve conter apenas letras minúsculas, números e hífen (-)."
      )
      .optional(),
    nomeReferencia: z
      .string()
      .trim()
      .max(120)
      .optional()
      .nullable()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? v : null
      ),
    mensagemBoasVindas: z
      .string()
      .trim()
      .max(300)
      .optional()
      .nullable()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? v : null
      ),
    descontoPercentual: z.coerce.number().min(0).max(95).optional(),
    mostrarTodos: z.boolean().optional(),
    ativo: z.boolean().optional(),
    expiraEm: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? v : null
      ),
    peixes: z.array(linkPeixeItemSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Nenhum campo informado para atualização.",
  });

export const criarUsuarioSchema = z.object({
  nome: z
    .string({ required_error: "Nome é obrigatório." })
    .trim()
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(120, "Nome muito longo."),
  email: z
    .string({ required_error: "E-mail é obrigatório." })
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido."),
  senha: z
    .string({ required_error: "Senha é obrigatória." })
    .min(6, "A senha deve ter pelo menos 6 caracteres.")
    .max(100, "Senha muito longa."),
  perfil: z.enum(["ADMIN", "CLIENTE"]).default("CLIENTE"),
  ativo: z.boolean().default(true),
});

export const atualizarUsuarioSchema = z
  .object({
    ativo: z.boolean().optional(),
    perfil: z.enum(["ADMIN", "CLIENTE"]).optional(),
    nome: z.string().trim().min(2, "Nome deve ter pelo menos 2 caracteres.").max(120).optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Informe um e-mail válido.")
      .optional(),
    senha: z
      .string()
      .min(6, "A nova senha deve ter pelo menos 6 caracteres.")
      .max(100)
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Nenhum campo informado para atualização.",
  });

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
