import type { PerfilUsuario } from "@/lib/session";
import type { StatusPedido, TipoDescontoAdmin } from "@/lib/validators";

export interface UsuarioResumo {
  id: number;
  nome: string;
  email: string;
  perfil: PerfilUsuario;
  ativo: boolean;
  criadoEm?: string;
}

export interface PeixeDTO {
  id: number;
  nome: string;
  preco: number;
  imagemUrl: string | null;
  disponivel: boolean;
  atualizadoEm: string;
}

export interface PeixeCatalogoPublicoDTO {
  id: number;
  nome: string;
  preco: number;
  imagemUrl: string | null;
  disponivel: boolean;
}

export interface LinkPeixeDTO {
  peixeId: number;
  precoEspecial: number | null;
  peixe?: {
    id: number;
    nome: string;
    preco: number;
  };
}

export interface LinkCatalogoDTO {
  id: number;
  token: string;
  titulo: string;
  nomeReferencia: string | null;
  mensagemBoasVindas: string | null;
  descontoPercentual: number;
  mostrarTodos: boolean;
  ativo: boolean;
  expiraEm: string | null;
  criadoEm: string;
  peixes: LinkPeixeDTO[];
  _count?: {
    pedidos: number;
  };
}

export interface LinkCatalogoPublicoDTO {
  token: string;
  titulo: string;
  mensagemBoasVindas: string | null;
  expiraEm: string | null;
}

export interface ItemPedidoDTO {
  id: number;
  peixeId: number;
  quantidade: number;
  precoOriginal: number;
  precoUnitario: number;
  peixe: {
    id: number;
    nome: string;
  };
}

export interface PedidoDTO {
  id: number;
  usuarioId: number | null;
  linkCatalogoId: number | null;
  nomeCliente: string;
  contatoCliente: string | null;
  status: StatusPedido;
  descontoPercentual: number;
  descontoAdminTipo: TipoDescontoAdmin;
  descontoAdminValor: number;
  descontoAdminAplicado: number;
  valorFrete: number;
  valorOriginal: number;
  valorTotal: number;
  observacao: string | null;
  criadoEm: string;
  usuario?: {
    id: number;
    nome: string;
    email: string;
  } | null;
  linkCatalogo?: {
    id: number;
    token: string;
    titulo: string;
    nomeReferencia: string | null;
  } | null;
  itens: ItemPedidoDTO[];
}
