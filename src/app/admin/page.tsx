"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clearAdminSession, getAdminSession } from "@/lib/admin-store";
import {
  signInWithSupabaseAuth,
  verifySupabaseAuthSession,
} from "@/lib/supabase";
import { LockIcon, MailIcon, ArrowRightIcon } from "@/components/ui/Icons";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const localSession = getAdminSession();
    if (localSession) {
      void verifySupabaseAuthSession(localSession).then((valid) => {
        if (valid) {
          router.replace("/admin/dashboard");
        } else {
          clearAdminSession();
        }
      });
    }
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Por favor, preencha o e-mail e a senha de acesso.");
      return;
    }

    setLoading(true);

    try {
      await signInWithSupabaseAuth(email.trim(), password, rememberMe);
      router.push("/admin/dashboard");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "E-mail ou senha incorretos."
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory text-ink flex flex-col justify-between py-8 px-4 sm:px-6 relative">
      {/* Topo: Logo Gizzar original */}
      <header className="container-page flex items-center justify-between">
        <Link href="/" className="inline-flex flex-col items-start group">
          <span className="font-display text-[26px] sm:text-[32px] font-medium leading-none tracking-[0.32em] pl-[0.32em] text-ink group-hover:text-gold-dark transition-colors">
            GIZZAR
          </span>
          <span className="mt-1 h-px w-8 bg-gold transition-all group-hover:w-12" />
        </Link>

        <Link
          href="/"
          className="text-[11px] font-semibold uppercase tracking-[0.2em] text-taupe hover:text-ink transition flex items-center gap-2"
        >
          <span>Ir para a loja</span>
          <ArrowRightIcon size={14} />
        </Link>
      </header>

      {/* Centro: Card Exclusivo de Login */}
      <main className="w-full max-w-md mx-auto my-auto py-10">
        <div className="card p-8 sm:p-10 shadow-[0_8px_30px_rgba(22,20,18,0.04)]">
          <div className="text-center">
            <p className="eyebrow">Acesso Restrito</p>
            <h1 className="heading-display mt-2 text-3xl sm:text-4xl text-ink font-medium">
              Painel de Controle
            </h1>
            <div className="gold-line mx-auto mt-3" />
            <p className="mt-3 text-xs text-taupe leading-relaxed">
              Gestão protegida da vitrine, inventário e pedidos do atelier.
            </p>
          </div>

          {error && (
            <div className="mt-6 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs font-semibold text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            <div>
              <label className="label" htmlFor="admin-email">
                E-mail
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-taupe/60">
                  <MailIcon size={16} />
                </div>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Digite seu e-mail"
                  className="input pl-11 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="label !mb-0" htmlFor="admin-password">
                  Senha
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-[11px] font-semibold text-taupe hover:text-ink transition uppercase tracking-wider cursor-pointer"
                >
                  {showPassword ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-taupe/60">
                  <LockIcon size={16} />
                </div>
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pl-11 text-sm"
                  required
                />
              </div>
            </div>

            <div className="flex items-center pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-stone text-ink focus:ring-gold/30 accent-[#161412]"
                />
                <span className="text-xs text-taupe">Manter conectado</span>
              </label>
            </div>

            <button
              id="admin-submit-btn"
              type="submit"
              disabled={loading}
              className="btn-primary w-full mt-3 py-3.5 text-sm font-semibold rounded-full cursor-pointer shadow-xs"
            >
              {loading ? "Entrando..." : "Entrar no painel"}
            </button>
          </form>
        </div>
      </main>

      {/* Rodapé */}
      <footer className="text-center text-[11px] uppercase tracking-[0.2em] text-taupe/70">
        GIZZAR &bull; Atelier & Gestão
      </footer>
    </div>
  );
}
