import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { AppFooter, AppHeader } from '../components/AppHeader';
import { EMAIL_CONTATO, LINK_PEDIDO_DE_ACESSO } from '../lib/contato';
import { ApiError, apiRequest } from '../lib/httpClient';
import { useTituloPagina } from '../lib/useTituloPagina';

interface AccessRequestResponse {
  mensagem: string;
}

interface FormValues {
  nome: string;
  email: string;
  organizacao: string;
  mensagem: string;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

const VALORES_VAZIOS: FormValues = { nome: '', email: '', organizacao: '', mensagem: '' };

const MINIMO_MENSAGEM = 20;

// As mesmas regras da API, para a pessoa saber o que falta antes de enviar.
function validar(values: FormValues): FieldErrors {
  const erros: FieldErrors = {};

  if (values.nome.trim().length < 2) erros.nome = 'Informe o seu nome.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    erros.email = 'Informe um e-mail válido.';
  }
  if (values.organizacao.trim().length < 2) {
    erros.organizacao = 'Informe o nome da organização.';
  }
  if (values.mensagem.trim().length < MINIMO_MENSAGEM) {
    erros.mensagem = `Conte em poucas linhas por que o grupo quer usar o Caixa Aberto (pelo menos ${MINIMO_MENSAGEM} caracteres).`;
  }

  return erros;
}

// Quem quer usar o Caixa Aberto com um grupo novo pede acesso aqui. Nao ha cadastro publico: o
// pedido chega para a equipe, que cria a conta de tesoureiro e responde pelo e-mail informado.
export function AccessRequestPage() {
  useTituloPagina('Solicitar acesso');
  const dicaEmailId = useId();
  const dicaMensagemId = useId();

  const [values, setValues] = useState<FormValues>(VALORES_VAZIOS);
  // Campo-armadilha: escondido de quem usa a tela, so robo preenche.
  const [site, setSite] = useState('');
  const [errosCampos, setErrosCampos] = useState<FieldErrors>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function alterar(campo: keyof FormValues, valor: string) {
    setValues((atuais) => ({ ...atuais, [campo]: valor }));
    setErrosCampos((atuais) => ({ ...atuais, [campo]: undefined }));
    setErro(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const proximosErros = validar(values);
    setErrosCampos(proximosErros);
    setErro(null);

    if (Object.keys(proximosErros).length > 0) return;

    setEnviando(true);

    try {
      const resposta = await apiRequest<AccessRequestResponse>('/solicitacoes-acesso', {
        method: 'POST',
        auth: false,
        body: {
          nome: values.nome.trim(),
          email: values.email.trim(),
          organizacao: values.organizacao.trim(),
          mensagem: values.mensagem.trim(),
          ...(site ? { site } : {}),
        },
      });

      setEnviado(resposta.mensagem);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.message);
        setErrosCampos((atuais) => ({ ...atuais, ...error.fields }));
      } else {
        setErro('Não foi possível enviar o pedido agora. Tente de novo em alguns minutos.');
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <AppHeader />

      <main>
        <h1>Solicitar acesso</h1>

        {enviado ? (
          <div className="pedido-enviado" role="status">
            <p className="pedido-enviado__titulo">{enviado}</p>
            <p>
              Enquanto isso, nada muda para o seu grupo. Quando a conta estiver pronta, você entra
              pela tela de entrada com o e-mail <strong>{values.email.trim()}</strong>.
            </p>
            <p>
              <Link to="/login">Voltar para a entrada</Link>
            </p>
          </div>
        ) : (
          <>
            <p>
              O Caixa Aberto é gratuito. Conte quem é o seu grupo e por que ele quer usar o sistema.
              A equipe cria a conta de tesoureiro e responde no e-mail que você informar.
            </p>
            <p className="pedido-acesso__nota">
              Se a sua organização já usa o Caixa Aberto, não precisa pedir: o tesoureiro dela
              cadastra o seu e-mail.
            </p>

            <form onSubmit={handleSubmit} noValidate className="formulario-coluna">
              <label>
                Seu nome
                <input
                  type="text"
                  value={values.nome}
                  onChange={(event) => alterar('nome', event.target.value)}
                  maxLength={150}
                  required
                  disabled={enviando}
                  autoComplete="name"
                  aria-invalid={errosCampos.nome ? true : undefined}
                />
                {errosCampos.nome && <small role="alert">{errosCampos.nome}</small>}
              </label>

              <label>
                Seu e-mail
                <input
                  type="email"
                  value={values.email}
                  onChange={(event) => alterar('email', event.target.value)}
                  required
                  disabled={enviando}
                  autoComplete="email"
                  aria-invalid={errosCampos.email ? true : undefined}
                  aria-describedby={errosCampos.email ? undefined : dicaEmailId}
                />
                {errosCampos.email && <small role="alert">{errosCampos.email}</small>}
              </label>
              {/* Dicas fora do label, para nao entrarem no nome do campo. */}
              {!errosCampos.email && (
                <small id={dicaEmailId}>A resposta e o acesso chegam por ele.</small>
              )}

              <label>
                Nome da organização
                <input
                  type="text"
                  value={values.organizacao}
                  onChange={(event) => alterar('organizacao', event.target.value)}
                  maxLength={150}
                  required
                  disabled={enviando}
                  autoComplete="organization"
                  aria-invalid={errosCampos.organizacao ? true : undefined}
                />
                {errosCampos.organizacao && <small role="alert">{errosCampos.organizacao}</small>}
              </label>

              <label>
                Por que o grupo quer usar o Caixa Aberto?
                <textarea
                  value={values.mensagem}
                  onChange={(event) => alterar('mensagem', event.target.value)}
                  maxLength={2000}
                  required
                  disabled={enviando}
                  aria-invalid={errosCampos.mensagem ? true : undefined}
                  aria-describedby={errosCampos.mensagem ? undefined : dicaMensagemId}
                />
                {errosCampos.mensagem && <small role="alert">{errosCampos.mensagem}</small>}
              </label>
              {!errosCampos.mensagem && (
                <small id={dicaMensagemId}>
                  Por exemplo: que grupo é, quem cuida do dinheiro hoje e o que vocês querem mostrar
                  a quem contribui.
                </small>
              )}

              <div className="campo-armadilha" aria-hidden="true">
                <label>
                  Site
                  <input
                    type="text"
                    name="site"
                    tabIndex={-1}
                    autoComplete="off"
                    value={site}
                    onChange={(event) => setSite(event.target.value)}
                  />
                </label>
              </div>

              {erro && (
                <p role="alert">
                  {erro} Se o problema continuar, escreva para{' '}
                  <a href={LINK_PEDIDO_DE_ACESSO}>{EMAIL_CONTATO}</a>.
                </p>
              )}

              <div className="acoes">
                <button type="submit" disabled={enviando}>
                  {enviando ? 'Enviando...' : 'Enviar pedido'}
                </button>
                <Link className="acao" data-variante="secundario" to="/login">
                  Cancelar
                </Link>
              </div>
            </form>
          </>
        )}
      </main>

      <AppFooter />
    </>
  );
}
