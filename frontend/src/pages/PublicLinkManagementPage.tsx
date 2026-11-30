import { useEffect, useMemo, useState } from 'react';

import { ConfirmacaoAcao } from '../components/ui/ConfirmacaoAcao';
import { ApiError, apiRequest } from '../lib/httpClient';
import { useTituloPagina } from '../lib/useTituloPagina';

interface PublicLinkResponse {
  token: string;
  ativo: boolean;
}

function montarUrlPublica(token: string): string {
  return `${window.location.origin}/transparencia/${token}`;
}

export function PublicLinkManagementPage() {
  useTituloPagina('Link público');

  const [link, setLink] = useState<PublicLinkResponse | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [processando, setProcessando] = useState(false);
  const [copiando, setCopiando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [confirmandoNovoLink, setConfirmandoNovoLink] = useState(false);

  const urlPublica = useMemo(() => (link ? montarUrlPublica(link.token) : ''), [link]);

  // Sem esta leitura a tela abria sem saber do link existente, e o unico botao
  // disponivel era o que gera outro token, derrubando o endereco ja distribuido.
  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      try {
        const atual = await apiRequest<PublicLinkResponse | null>(
          '/organizacoes/atual/link-publico',
        );
        if (!cancelado) setLink(atual?.token ? atual : null);
      } catch (error) {
        if (!cancelado) {
          setErro(
            error instanceof ApiError
              ? error.message
              : 'Não foi possível carregar o link público atual',
          );
        }
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    void carregar();

    return () => {
      cancelado = true;
    };
  }, []);

  async function gerarLink() {
    setProcessando(true);
    setErro(null);
    setMensagem(null);

    try {
      const resposta = await apiRequest<PublicLinkResponse>('/organizacoes/atual/link-publico', {
        method: 'POST',
      });
      setLink(resposta);
      setConfirmandoNovoLink(false);
      setMensagem('Link público gerado e ativado.');
    } catch (error) {
      setErro(error instanceof ApiError ? error.message : 'Não foi possível gerar o link público');
    } finally {
      setProcessando(false);
    }
  }

  async function alterarEstado(ativo: boolean) {
    setProcessando(true);
    setErro(null);
    setMensagem(null);

    try {
      const resposta = await apiRequest<PublicLinkResponse>('/organizacoes/atual/link-publico', {
        method: 'PATCH',
        body: { ativo },
      });
      setLink(resposta);
      setMensagem(ativo ? 'Link público ativado.' : 'Link público desativado.');
    } catch (error) {
      setErro(
        error instanceof ApiError ? error.message : 'Não foi possível alterar o link público',
      );
    } finally {
      setProcessando(false);
    }
  }

  async function copiarLink() {
    if (!urlPublica) {
      return;
    }

    setCopiando(true);
    setErro(null);
    setMensagem(null);

    try {
      await navigator.clipboard.writeText(urlPublica);
      setMensagem('Link público copiado.');
    } catch {
      setErro('Não foi possível copiar o link público.');
    } finally {
      setCopiando(false);
    }
  }

  return (
    <main>
      <div className="cabecalho-pagina">
        <div>
          <h1>Link público</h1>
          <p className="cabecalho-pagina__apoio">
            O endereço que qualquer pessoa pode abrir para acompanhar a prestação de contas, sem
            login e sem dados pessoais.
          </p>
        </div>
      </div>

      <section className="public-link-panel">
        <p>
          Situação:{' '}
          <span className="etiqueta">
            {carregando ? 'Carregando' : link ? (link.ativo ? 'Ativo' : 'Inativo') : 'Não gerado'}
          </span>
        </p>

        {link && (
          <label>
            Endereço público
            <input type="text" value={urlPublica} readOnly />
            <small>
              Gerar um novo link troca este endereço, e quem já recebeu o anterior deixa de
              conseguir abrir a prestação de contas.
            </small>
          </label>
        )}

        {/* Copiar e a acao do dia a dia, por isso e a principal. Gerar outro link derruba o
            endereco ja divulgado e passa por confirmacao. Ativar e desativar viram um botao so,
            que mostra a acao possivel agora. */}
        {!link ? (
          <div className="public-link-actions">
            <button type="button" onClick={gerarLink} disabled={processando || carregando}>
              {processando ? 'Gerando...' : 'Gerar link público'}
            </button>
          </div>
        ) : confirmandoNovoLink ? (
          <ConfirmacaoAcao
            perigo
            pergunta="Gerar um novo link público?"
            consequencia="O endereço atual para de funcionar na hora, e quem já o recebeu não consegue mais abrir a prestação de contas. Você precisará divulgar o novo endereço."
            rotuloConfirmar="Gerar novo link"
            rotuloProcessando="Gerando..."
            processando={processando}
            aoConfirmar={() => void gerarLink()}
            aoCancelar={() => setConfirmandoNovoLink(false)}
          />
        ) : (
          <div className="public-link-actions">
            <button type="button" onClick={copiarLink} disabled={copiando || carregando}>
              {copiando ? 'Copiando...' : 'Copiar'}
            </button>

            {link.ativo && (
              <a
                className="acao"
                data-variante="secundario"
                href={urlPublica}
                target="_blank"
                rel="noreferrer"
              >
                Abrir página
              </a>
            )}

            <button
              type="button"
              data-variante="secundario"
              onClick={() => alterarEstado(!link.ativo)}
              disabled={processando || carregando}
            >
              {link.ativo ? 'Desativar' : 'Ativar'}
            </button>

            <button
              type="button"
              data-variante="secundario"
              onClick={() => setConfirmandoNovoLink(true)}
              disabled={processando || carregando}
            >
              Gerar novo link
            </button>
          </div>
        )}
      </section>

      {mensagem && <p role="status">{mensagem}</p>}
      {erro && <p role="alert">{erro}</p>}
    </main>
  );
}
