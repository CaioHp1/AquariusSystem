"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, AlertCircle, Loader2 } from "lucide-react";

interface LoginFormProps {
  initialError?: string;
}

export function LoginForm({ initialError }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(initialError ?? null);
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (!email.trim() || !senha) {
      setErro("Preencha o e-mail e a senha para continuar.");
      return;
    }

    setCarregando(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), senha }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErro(data.error || "Não foi possível entrar. Verifique seus dados.");
        setCarregando(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setErro("Erro de conexão com o servidor. Tente novamente.");
      setCarregando(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-aqua-50 via-slate-50 to-cyan-100/60 px-4 py-10">
      {/* Elementos decorativos sutis inspirados em água */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-aqua-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-cyan-200/40 blur-3xl" />

      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-aqua-100 bg-white/95 p-8 shadow-xl shadow-aqua-950/5 backdrop-blur">
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="mb-3 h-24 w-24 overflow-hidden rounded-full bg-slate-950 shadow-lg ring-4 ring-aqua-200/80">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-aquarius.jpg"
                alt="Aquarius Piscicultura"
                className="h-full w-full object-cover"
              />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Aquarius Piscicultura
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Catálogo e Pedidos de Peixes Ornamentais
            </p>
          </div>

          {erro && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{erro}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-base font-bold text-slate-800"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@gmail.com"
                  className="w-full rounded-xl border-2 border-slate-300 bg-white py-3 pl-11 pr-4 text-base text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-aqua-600 focus:ring-2 focus:ring-aqua-500/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="senha"
                className="mb-1.5 block text-base font-bold text-slate-800"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                <input
                  id="senha"
                  name="senha"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full rounded-xl border-2 border-slate-300 bg-white py-3 pl-11 pr-4 text-base text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-aqua-600 focus:ring-2 focus:ring-aqua-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={carregando}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-aqua-700 px-4 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:bg-aqua-800 focus:outline-none focus:ring-2 focus:ring-aqua-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {carregando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Entrando...
                </>
              ) : (
                "Entrar"
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-400">
            Acesso restrito a usuários previamente autorizados.
          </p>
        </div>
      </div>
    </main>
  );
}
