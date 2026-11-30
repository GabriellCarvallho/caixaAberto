import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { AppFooter, AppHeader } from '../components/AppHeader';
import { ApiError, apiRequest } from '../lib/httpClient';
import { clearSession, setToken } from '../lib/session';
import { useTituloPagina } from '../lib/useTituloPagina';

interface LoginResponse {
  token: string;
  usuario: {
    id: string;
    nome: string;
    email: string;
  };
}

// A API hospedada hiberna depois de 15 minutos parada e a primeira requisicao leva
// perto de um minuto. Sem aviso, a tela parece travada logo no primeiro contato.
const ESPERA_ATE_AVISAR_MS = 5000;

// O destino vem do redirecionamento da area protegida. So caminhos internos sao aceitos, para o
// state nao virar porta para outro site.
function destinoDepoisDoLogin(state: unknown): string {
  const de = (state as { de?: unknown } | null)?.de;

  return typeof de === 'string' && de.startsWith('/') && !de.startsWith('//') && de !== '/login'
    ? de
    : '/lancamentos';
}

// So o que o sistema ja faz: a pagina apresenta o produto, nao promete recurso.
const RECURSOS = [
  {
    titulo: 'Lançamentos com comprovante',
    descricao:
      'Cada entrada e saída tem categoria, data, responsável e o comprovante anexado. Um estorno fica registrado, sem apagar o lançamento original.',
  },
  {
    titulo: 'Extrato do mês',
    descricao:
      'Saldo, entradas e saídas, comparação com o mês anterior e resumo por categoria. A listagem sai em CSV e o extrato pode ser salvo em PDF.',
  },
  {
    titulo: 'Página pública de transparência',
    descricao:
      'Um link para quem contribui conferir os lançamentos do mês, o resumo por categoria e as metas, sem precisar de conta. Pode ser desativado quando quiser.',
  },
  {
    titulo: 'Metas de arrecadação',
    descricao: 'Defina um valor e um prazo e acompanhe quanto as entradas do período já cobriram.',
  },
  {
    titulo: 'Papéis e mais de uma organização',
    descricao:
      'Tesoureiros registram e corrigem; consultores acompanham. A mesma pessoa pode participar de várias organizações e alternar entre elas.',
  },
];

export function LoginPage() {
  useTituloPagina('Entrar');

  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [servidorAcordando, setServidorAcordando] = useState(false);

  useEffect(() => {
    if (!enviando) {
      return;
    }

    const temporizador = setTimeout(() => setServidorAcordando(true), ESPERA_ATE_AVISAR_MS);

    return () => clearTimeout(temporizador);
  }, [enviando]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setServidorAcordando(false);
    setEnviando(true);

    try {
      const resposta = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        auth: false,
        body: { email, senha },
      });

      clearSession();
      setToken(resposta.token);

      navigate(destinoDepoisDoLogin(location.state), { replace: true });
    } catch (error) {
      setErro(error instanceof ApiError ? error.message : 'Não foi possível entrar');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <AppHeader />

      {/* A entrada tambem apresenta o produto: quem chega pelo link de alguem entende o que e o
          Caixa Aberto e como conseguir acesso, sem perder o formulario de vista. */}
      <main data-largura="ampla" className="apresentacao">
        <section className="apresentacao__topo" aria-labelledby="apresentacao-titulo">
          <p className="apresentacao__rotulo">
            Para comissões de formatura, centros acadêmicos, atléticas e outros grupos
          </p>
          <h1 id="apresentacao-titulo">O caixa do seu grupo, aberto para quem contribui.</h1>
          <p className="apresentacao__chamada">
            Registre cada entrada e saída com comprovante e mostre as contas a todos por um link
            público.
          </p>
          <p className="apresentacao__gratuito">
            <strong>Uso gratuito.</strong> Sem plano pago e sem cobrança por organização ou por
            membro.
          </p>
        </section>

        <section className="apresentacao__login" aria-labelledby="entrar-titulo">
          <h2 id="entrar-titulo">Entrar</h2>
          <p>Acesse o caixa da sua organização para registrar e consultar lançamentos.</p>

          <form onSubmit={handleSubmit} className="formulario-coluna">
            <label>
              E-mail
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={enviando}
                autoComplete="email"
              />
            </label>

            <label>
              Senha
              <input
                type="password"
                value={senha}
                onChange={(event) => setSenha(event.target.value)}
                required
                disabled={enviando}
                autoComplete="current-password"
              />
            </label>

            {erro && <p role="alert">{erro}</p>}

            {servidorAcordando && (
              <p role="status">
                O servidor estava em repouso e está sendo acionado. A primeira entrada do dia pode
                levar até um minuto.
              </p>
            )}

            <button type="submit" disabled={enviando}>
              {enviando ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <ul className="apresentacao__atalhos">
            <li>
              <Link to="/esqueci-senha">Esqueci minha senha</Link>
            </li>
            <li>
              <Link to="/solicitar-acesso">Ainda não tem conta?</Link>
            </li>
          </ul>
        </section>

        <section className="apresentacao__recursos" aria-labelledby="recursos-titulo">
          <h2 id="recursos-titulo">O que o Caixa Aberto faz</h2>
          <ol className="recursos">
            {RECURSOS.map((recurso, indice) => (
              <li key={recurso.titulo}>
                <span className="recursos__numero" aria-hidden="true">
                  {String(indice + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3>{recurso.titulo}</h3>
                  <p>{recurso.descricao}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="apresentacao__acesso" id="acesso" aria-labelledby="acesso-titulo">
          <h2 id="acesso-titulo">Como conseguir acesso</h2>
          <dl>
            <dt>Sua organização já usa o Caixa Aberto</dt>
            <dd>
              Peça ao tesoureiro para cadastrar o seu e-mail. Você entra como tesoureiro, que
              registra os lançamentos, ou como consultor, que acompanha sem alterar nada.
            </dd>
            <dt>Quer usar com um grupo novo</dt>
            <dd>
              Conte quem é o grupo e por que ele quer usar o Caixa Aberto. A equipe cria a conta de
              tesoureiro e responde no e-mail que você informar.
              <span className="apresentacao__pedido">
                <Link className="acao" data-variante="secundario" to="/solicitar-acesso">
                  Solicitar acesso
                </Link>
              </span>
            </dd>
          </dl>
        </section>
      </main>

      <AppFooter />
    </>
  );
}
