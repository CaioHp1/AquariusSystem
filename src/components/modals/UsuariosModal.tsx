"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Shield,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import type { UsuarioResumo } from "@/types";
import type { PerfilUsuario } from "@/lib/session";

interface UsuariosModalProps {
  open: boolean;
  onClose: () => void;
  currentUserId: number;
}

export function UsuariosModal({
  open,
  onClose,
  currentUserId,
}: UsuariosModalProps) {
  const [usuarios, setUsuarios] = useState<UsuarioResumo[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [atualizandoId, setAtualizandoId] = useState<number | null>(null);

  // Campos do formulário de novo usuário
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [perfil, setPerfil] = useState<PerfilUsuario>("CLIENTE");
  const [ativo, setAtivo] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregarUsuarios = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const response = await fetch("/api/usuarios", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível carregar os usuários.");
        return;
      }
      setUsuarios(data.usuarios ?? []);
    } catch {
      setErro("Erro de conexão ao carregar usuários.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setSucesso(null);
      setErro(null);
      void carregarUsuarios();
    }
  }, [open, carregarUsuarios]);

  async function handleCriarUsuario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setSucesso(null);

    if (senha.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setSalvando(true);
    try {
      const response = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim(),
          email: email.trim().toLowerCase(),
          senha,
          perfil,
          ativo,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível cadastrar o usuário.");
        setSalvando(false);
        return;
      }

      setUsuarios((prev) => [...prev, data.usuario]);
      setNome("");
      setEmail("");
      setSenha("");
      setPerfil("CLIENTE");
      setAtivo(true);
      setMostrarForm(false);
      setSucesso(`Usuário "${data.usuario.nome}" cadastrado com sucesso.`);
    } catch {
      setErro("Erro de conexão ao cadastrar usuário.");
    } finally {
      setSalvando(false);
    }
  }

  async function handleToggleAtivo(usuario: UsuarioResumo) {
    setAtualizandoId(usuario.id);
    setErro(null);
    setSucesso(null);

    try {
      const response = await fetch(`/api/usuarios/${usuario.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !usuario.ativo }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível atualizar a permissão.");
        return;
      }

      setUsuarios((prev) =>
        prev.map((u) => (u.id === usuario.id ? data.usuario : u))
      );
      setSucesso(
        data.usuario.ativo
          ? `Acesso ativado para ${data.usuario.nome}.`
          : `Acesso revogado para ${data.usuario.nome}.`
      );
    } catch {
      setErro("Erro de conexão ao alterar permissão.");
    } finally {
      setAtualizandoId(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gerenciar Usuários"
      subtitle="Cadastre novos usuários autorizados e ative ou revogue permissões de login."
      maxWidthClass="max-w-2xl"
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">
          {usuarios.length} {usuarios.length === 1 ? "usuário" : "usuários"}{" "}
          cadastrados
        </span>
        <button
          type="button"
          onClick={() => {
            setMostrarForm((v) => !v);
            setErro(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-aqua-700"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {mostrarForm ? "Fechar formulário" : "Novo Usuário"}
        </button>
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

      {mostrarForm && (
        <form
          onSubmit={handleCriarUsuario}
          className="mb-5 space-y-3 rounded-2xl border border-aqua-200 bg-aqua-50/40 p-4"
        >
          <h3 className="text-sm font-semibold text-slate-800">
            Cadastrar novo usuário
          </h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome *
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Nome completo"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                E-mail *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@aquarius.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Senha inicial *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Perfil
              </label>
              <select
                value={perfil}
                onChange={(e) => setPerfil(e.target.value as PerfilUsuario)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              >
                <option value="CLIENTE">Cliente</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={ativo}
                onChange={(e) => setAtivo(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
              />
              Permissão de login ativa
            </label>

            <button
              type="submit"
              disabled={salvando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
            >
              {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Salvar usuário
            </button>
          </div>
        </form>
      )}

      {carregando && usuarios.length === 0 ? (
        <div className="flex items-center justify-center py-10 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-aqua-600" />
          Carregando usuários...
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {usuarios.map((usuario) => {
            const isSelf = usuario.id === currentUserId;
            return (
              <div
                key={usuario.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {usuario.nome}
                    </span>
                    {isSelf && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                        Você
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        usuario.perfil === "ADMIN"
                          ? "bg-aqua-100 text-aqua-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {usuario.perfil === "ADMIN" && (
                        <Shield className="h-3 w-3" />
                      )}
                      {usuario.perfil === "ADMIN" ? "Admin" : "Cliente"}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        usuario.ativo
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {usuario.ativo ? "Ativo" : "Sem permissão"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {usuario.email}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isSelf || atualizandoId === usuario.id}
                  onClick={() => void handleToggleAtivo(usuario)}
                  title={
                    isSelf
                      ? "Não é possível revogar a própria permissão"
                      : usuario.ativo
                      ? "Revogar permissão de login"
                      : "Ativar permissão de login"
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    usuario.ativo
                      ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  {atualizandoId === usuario.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : usuario.ativo ? (
                    <UserX className="h-3.5 w-3.5" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}
                  {usuario.ativo ? "Revogar" : "Ativar"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
