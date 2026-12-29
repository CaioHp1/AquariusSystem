"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Link2,
  Loader2,
  Percent,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import { formatCurrency } from "@/lib/format";
import type { LinkCatalogoDTO, PeixeDTO } from "@/types";

interface LinksModalProps {
  open: boolean;
  onClose: () => void;
  peixes: PeixeDTO[];
}

interface SelecaoPeixeState {
  selecionado: boolean;
  precoEspecial: string;
}

function formatDateInput(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function isExpirado(iso: string | null): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

export function LinksModal({ open, onClose, peixes }: LinksModalProps) {
  const [links, setLinks] = useState<LinkCatalogoDTO[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [copiadoToken, setCopiadoToken] = useState<string | null>(null);
  const [acaoId, setAcaoId] = useState<number | null>(null);

  // Estado do formulário (criação / edição)
  const [modoForm, setModoForm] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [titulo, setTitulo] = useState("");
  const [nomeReferencia, setNomeReferencia] = useState("");
  const [tokenCustom, setTokenCustom] = useState("");
  const [mensagemBoasVindas, setMensagemBoasVindas] = useState("");
  const [descontoPercentual, setDescontoPercentual] = useState("0");
  const [mostrarTodos, setMostrarTodos] = useState(false);
  const [ativo, setAtivo] = useState(true);
  const [expiraEm, setExpiraEm] = useState("");
  const [selecaoPeixes, setSelecaoPeixes] = useState<
    Record<number, SelecaoPeixeState>
  >({});
  const [salvando, setSalvando] = useState(false);

  const carregarLinks = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const response = await fetch("/api/links", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível carregar os links.");
        return;
      }
      setLinks(data.links ?? []);
    } catch {
      setErro("Erro de conexão ao carregar links.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setErro(null);
      setSucesso(null);
      setModoForm(false);
      setEditandoId(null);
      void carregarLinks();
    }
  }, [open, carregarLinks]);

  function iniciarNovoLink() {
    setErro(null);
    setSucesso(null);
    setEditandoId(null);
    setTitulo("");
    setNomeReferencia("");
    setTokenCustom("");
    setMensagemBoasVindas("");
    setDescontoPercentual("0");
    setMostrarTodos(false);
    setAtivo(true);
    setExpiraEm("");
    const inicial: Record<number, SelecaoPeixeState> = {};
    for (const p of peixes) {
      inicial[p.id] = { selecionado: false, precoEspecial: "" };
    }
    setSelecaoPeixes(inicial);
    setModoForm(true);
  }

  function iniciarEdicao(link: LinkCatalogoDTO) {
    setErro(null);
    setSucesso(null);
    setEditandoId(link.id);
    setTitulo(link.titulo);
    setNomeReferencia(link.nomeReferencia ?? "");
    setTokenCustom(link.token);
    setMensagemBoasVindas(link.mensagemBoasVindas ?? "");
    setDescontoPercentual(String(link.descontoPercentual ?? 0));
    setMostrarTodos(link.mostrarTodos);
    setAtivo(link.ativo);
    setExpiraEm(formatDateInput(link.expiraEm));

    const mapLink = new Map(link.peixes.map((lp) => [lp.peixeId, lp]));
    const inicial: Record<number, SelecaoPeixeState> = {};
    for (const p of peixes) {
      const item = mapLink.get(p.id);
      inicial[p.id] = {
        selecionado: Boolean(item),
        precoEspecial:
          item?.precoEspecial !== null && item?.precoEspecial !== undefined
            ? String(item.precoEspecial)
            : "",
      };
    }
    setSelecaoPeixes(inicial);
    setModoForm(true);
  }

  const qtdSelecionados = useMemo(
    () =>
      Object.values(selecaoPeixes).filter((item) => item.selecionado).length,
    [selecaoPeixes]
  );

  const descontoNumPreview = useMemo(() => {
    const val = Number(descontoPercentual.replace(",", "."));
    return Number.isFinite(val) && val > 0 ? Math.min(95, val) : 0;
  }, [descontoPercentual]);

  async function handleSalvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setSucesso(null);

    const descontoNum = Number(descontoPercentual.replace(",", ".") || "0");
    if (!Number.isFinite(descontoNum) || descontoNum < 0 || descontoNum > 95) {
      setErro("Informe um desconto percentual entre 0% e 95%.");
      return;
    }

    const peixesPayload: Array<{
      peixeId: number;
      precoEspecial: number | null;
    }> = [];

    for (const p of peixes) {
      const cfg = selecaoPeixes[p.id];
      if (!cfg) continue;

      const precoEspTrim = cfg.precoEspecial.trim();
      let precoEspecialNum: number | null = null;
      if (precoEspTrim !== "") {
        const parsed = Number(precoEspTrim.replace(",", "."));
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setErro(`Preço especial inválido para "${p.nome}".`);
          return;
        }
        precoEspecialNum = parsed;
      }

      if (mostrarTodos) {
        // Quando mostra todos, só envia overrides de preço especial
        if (precoEspecialNum !== null) {
          peixesPayload.push({
            peixeId: p.id,
            precoEspecial: precoEspecialNum,
          });
        }
      } else if (cfg.selecionado) {
        peixesPayload.push({
          peixeId: p.id,
          precoEspecial: precoEspecialNum,
        });
      }
    }

    if (!mostrarTodos && peixesPayload.length === 0) {
      setErro(
        'Selecione pelo menos um peixe ou escolha a opção "Todo o catálogo".'
      );
      return;
    }

    setSalvando(true);
    try {
      const url = editandoId ? `/api/links/${editandoId}` : "/api/links";
      const method = editandoId ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: titulo.trim(),
          nomeReferencia: nomeReferencia.trim() || null,
          token: tokenCustom.trim().toLowerCase() || undefined,
          mensagemBoasVindas: mensagemBoasVindas.trim() || null,
          descontoPercentual: descontoNum,
          mostrarTodos,
          ativo,
          expiraEm: expiraEm || null,
          peixes: peixesPayload,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível salvar o link.");
        setSalvando(false);
        return;
      }

      if (editandoId) {
        setLinks((prev) =>
          prev.map((l) => (l.id === editandoId ? data.link : l))
        );
        setSucesso(`Link "${data.link.titulo}" atualizado com sucesso.`);
      } else {
        setLinks((prev) => [data.link, ...prev]);
        setSucesso(`Link exclusivo "${data.link.titulo}" criado! Copie e envie ao cliente.`);
      }

      setModoForm(false);
      setEditandoId(null);
    } catch {
      setErro("Erro de conexão ao salvar link.");
    } finally {
      setSalvando(false);
    }
  }

  async function handleAlternarAtivo(link: LinkCatalogoDTO) {
    setAcaoId(link.id);
    setErro(null);
    setSucesso(null);
    try {
      const response = await fetch(`/api/links/${link.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !link.ativo }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível alterar o status do link.");
        return;
      }
      setLinks((prev) => prev.map((l) => (l.id === link.id ? data.link : l)));
    } catch {
      setErro("Erro de conexão ao alterar status.");
    } finally {
      setAcaoId(null);
    }
  }

  async function handleRemover(link: LinkCatalogoDTO) {
    const ok = window.confirm(
      `Deseja excluir o link "${link.titulo}"?\n\nOs pedidos já feitos por este link serão preservados no histórico.`
    );
    if (!ok) return;

    setAcaoId(link.id);
    setErro(null);
    setSucesso(null);
    try {
      const response = await fetch(`/api/links/${link.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível remover o link.");
        return;
      }
      setLinks((prev) => prev.filter((l) => l.id !== link.id));
      setSucesso(`Link "${link.titulo}" removido.`);
    } catch {
      setErro("Erro de conexão ao remover link.");
    } finally {
      setAcaoId(null);
    }
  }

  function montarUrlCompleta(token: string): string {
    if (typeof window === "undefined") return `/c/${token}`;
    return `${window.location.origin}/c/${token}`;
  }

  async function handleCopiar(token: string) {
    const url = montarUrlCompleta(token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiadoToken(token);
      setTimeout(() => {
        setCopiadoToken((curr) => (curr === token ? null : curr));
      }, 2000);
    } catch {
      window.prompt("Copie o link abaixo:", url);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Links para Clientes"
      subtitle="Escolha quais peixes cada cliente vê e os valores discretos — o cliente vê apenas o catálogo normal, sem aviso de desconto ou tabela à parte."
      maxWidthClass="max-w-3xl"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">
          {links.length}{" "}
          {links.length === 1 ? "link configurado" : "links configurados"}
        </span>

        {!modoForm ? (
          <button
            type="button"
            onClick={iniciarNovoLink}
            className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-aqua-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Link
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setModoForm(false);
              setEditandoId(null);
              setErro(null);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Voltar para lista
          </button>
        )}
      </div>

      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {sucesso && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{sucesso}</span>
        </div>
      )}

      {modoForm ? (
        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Título exibido ao cliente *
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Catálogo de Peixes Ornamentais"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Cliente / Referência interna{" "}
                <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                type="text"
                value={nomeReferencia}
                onChange={(e) => setNomeReferencia(e.target.value)}
                placeholder="Ex.: João (Loja Mar Azul)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Código do link{" "}
                <span className="font-normal text-slate-400">
                  (vazio = automático)
                </span>
              </label>
              <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 focus-within:border-aqua-500 focus-within:ring-2 focus-within:ring-aqua-500/20">
                <span className="bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-400">
                  /c/
                </span>
                <input
                  type="text"
                  value={tokenCustom}
                  onChange={(e) =>
                    setTokenCustom(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
                    )
                  }
                  placeholder="ex: joao-vip"
                  className="w-full border-0 px-2.5 py-2 text-sm outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Desconto geral (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="95"
                    step="0.5"
                    value={descontoPercentual}
                    onChange={(e) => setDescontoPercentual(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 py-2 pl-3 pr-8 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
                  />
                  <Percent className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Expira em{" "}
                  <span className="font-normal text-slate-400">(opc.)</span>
                </label>
                <input
                  type="date"
                  value={expiraEm}
                  onChange={(e) => setExpiraEm(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Mensagem de boas-vindas{" "}
              <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <input
              type="text"
              maxLength={300}
              value={mensagemBoasVindas}
              onChange={(e) => setMensagemBoasVindas(e.target.value)}
              placeholder="Ex.: Condição especial preparada para o seu pedido desta semana!"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
            />
          </div>

          {/* Escopo de visibilidade */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              O que este cliente poderá visualizar?
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMostrarTodos(false)}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  !mostrarTodos
                    ? "border-aqua-500 bg-aqua-50/70 ring-2 ring-aqua-500/20"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <span className="block text-sm font-semibold text-slate-900">
                  Apenas peixes escolhidos
                </span>
                <span className="block text-xs text-slate-500">
                  O cliente vê somente as espécies marcadas abaixo.
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMostrarTodos(true)}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  mostrarTodos
                    ? "border-aqua-500 bg-aqua-50/70 ring-2 ring-aqua-500/20"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <span className="block text-sm font-semibold text-slate-900">
                  Todo o catálogo
                </span>
                <span className="block text-xs text-slate-500">
                  Exibe todos os peixes com o desconto do link (e preços
                  especiais opcionais).
                </span>
              </button>
            </div>
          </div>

          {/* Tabela de seleção e preço especial por peixe */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-800">
                  {mostrarTodos
                    ? "Preços especiais opcionais por peixe"
                    : `Peixes visíveis neste link (${qtdSelecionados} selecionados)`}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {mostrarTodos
                    ? "Preencha apenas nos peixes em que deseja sobrescrever o desconto geral."
                    : "Marque os peixes que aparecerão e, se quiser, informe um preço especial em R$."}
                </p>
              </div>
              {!mostrarTodos && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<number, SelecaoPeixeState> = {};
                      for (const p of peixes) {
                        next[p.id] = {
                          selecionado: true,
                          precoEspecial:
                            selecaoPeixes[p.id]?.precoEspecial ?? "",
                        };
                      }
                      setSelecaoPeixes(next);
                    }}
                    className="text-xs font-semibold text-aqua-700 hover:underline"
                  >
                    Marcar todos
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<number, SelecaoPeixeState> = {};
                      for (const p of peixes) {
                        next[p.id] = {
                          selecionado: false,
                          precoEspecial: "",
                        };
                      }
                      setSelecaoPeixes(next);
                    }}
                    className="text-xs font-medium text-slate-500 hover:underline"
                  >
                    Limpar
                  </button>
                </div>
              )}
            </div>

            <div className="max-h-56 divide-y divide-slate-200/70 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {peixes.map((peixe) => {
                const cfg = selecaoPeixes[peixe.id] ?? {
                  selecionado: false,
                  precoEspecial: "",
                };
                const precoComDesc =
                  descontoNumPreview > 0
                    ? Math.round(
                        peixe.preco * (1 - descontoNumPreview / 100) * 100
                      ) / 100
                    : peixe.preco;

                return (
                  <div
                    key={peixe.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs ${
                      !mostrarTodos && cfg.selecionado ? "bg-aqua-50/50" : ""
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      {!mostrarTodos && (
                        <input
                          type="checkbox"
                          checked={cfg.selecionado}
                          onChange={(e) =>
                            setSelecaoPeixes((prev) => ({
                              ...prev,
                              [peixe.id]: {
                                ...cfg,
                                selecionado: e.target.checked,
                              },
                            }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="block truncate font-semibold text-slate-800">
                          {peixe.nome}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Tabela: {formatCurrency(peixe.preco)}
                          {descontoNumPreview > 0 && (
                            <>
                              {" "}
                              →{" "}
                              <strong className="text-emerald-700">
                                {formatCurrency(precoComDesc)}
                              </strong>
                            </>
                          )}
                        </span>
                      </div>
                    </label>

                    {(mostrarTodos || cfg.selecionado) && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400">
                          Preço especial:
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={cfg.precoEspecial}
                          onChange={(e) =>
                            setSelecaoPeixes((prev) => ({
                              ...prev,
                              [peixe.id]: {
                                ...cfg,
                                precoEspecial: e.target.value,
                              },
                            }))
                          }
                          placeholder={precoComDesc.toFixed(2)}
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-aqua-500"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={ativo}
                onChange={(e) => setAtivo(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
              />
              Link ativo imediatamente
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setModoForm(false);
                  setEditandoId(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
              >
                {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editandoId ? "Salvar link" : "Criar link exclusivo"}
              </button>
            </div>
          </div>
        </form>
      ) : carregando && links.length === 0 ? (
        <div className="flex items-center justify-center py-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-aqua-600" />
          Carregando links...
        </div>
      ) : links.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center">
          <Link2 className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-600">
            Nenhum link exclusivo criado ainda.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Crie um link personalizado para enviar ao cliente sem que ele
            precise fazer login.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {links.map((link) => {
            const expirado = isExpirado(link.expiraEm);
            const urlCompleta = montarUrlCompleta(link.token);
            const copiado = copiadoToken === link.token;
            const qtdPedidos = link._count?.pedidos ?? 0;

            return (
              <div
                key={link.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {link.titulo}
                      </h3>
                      {link.descontoPercentual > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          {link.descontoPercentual}% OFF
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          !link.ativo
                            ? "bg-slate-100 text-slate-600"
                            : expirado
                            ? "bg-amber-50 text-amber-700"
                            : "bg-aqua-50 text-aqua-700"
                        }`}
                      >
                        {!link.ativo
                          ? "Pausado"
                          : expirado
                          ? "Expirado"
                          : "Ativo"}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      {link.nomeReferencia && (
                        <span>
                          Para:{" "}
                          <strong className="font-medium text-slate-700">
                            {link.nomeReferencia}
                          </strong>
                        </span>
                      )}
                      <span>
                        {link.mostrarTodos
                          ? "Catálogo completo"
                          : `${link.peixes.length} ${
                              link.peixes.length === 1
                                ? "peixe liberado"
                                : "peixes liberados"
                            }`}
                      </span>
                      <span>
                        {qtdPedidos}{" "}
                        {qtdPedidos === 1 ? "pedido" : "pedidos"}
                      </span>
                      {link.expiraEm && (
                        <span>
                          Válido até{" "}
                          {new Date(link.expiraEm).toLocaleDateString("pt-BR")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => iniciarEdicao(link)}
                      title="Editar link"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-aqua-600" />
                      Editar
                    </button>
                    <button
                      type="button"
                      disabled={acaoId === link.id}
                      onClick={() => void handleAlternarAtivo(link)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                        link.ativo
                          ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {link.ativo ? "Pausar" : "Ativar"}
                    </button>
                    <button
                      type="button"
                      disabled={acaoId === link.id}
                      onClick={() => void handleRemover(link)}
                      title="Excluir link"
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Barra de URL e cópia rápida */}
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <Link2 className="h-4 w-4 shrink-0 text-aqua-600" />
                  <code className="min-w-0 flex-1 truncate text-xs text-slate-700">
                    {urlCompleta}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopiar(link.token)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      copiado
                        ? "bg-emerald-600 text-white"
                        : "bg-aqua-600 text-white hover:bg-aqua-700"
                    }`}
                  >
                    {copiado ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar link
                      </>
                    )}
                  </button>
                  <a
                    href={`/c/${link.token}`}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir catálogo como o cliente verá"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
