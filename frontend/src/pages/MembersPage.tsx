import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { ConfirmacaoAcao } from '../components/ui/ConfirmacaoAcao';
import { EstadoVazio } from '../components/ui/EstadoVazio';
import { TabelaEsqueleto } from '../components/ui/TabelaEsqueleto';
import { TabelaRolavel } from '../components/ui/TabelaRolavel';
import { formatarData, rotuloPapel } from '../lib/formato';
import { ApiError, apiRequest } from '../lib/httpClient';
import { getOrganizationId, podeEscrever } from '../lib/session';
import type { Papel } from '../lib/session';
import { useTituloPagina } from '../lib/useTituloPagina';

// `ativo` e o vinculo; `usuario.ativo` e a conta. A conta inativada continua vinculada.
interface Member {
  id: string;
  usuario: { id: string; nome: string; email: string; ativo: boolean };
  papel: Papel;
  dataVinculo: string;
  ativo: boolean;
}

interface MemberListResponse {
  dados: Member[];
}

// GET /organizacoes/{id}/membros exige o id real da organizacao no caminho. O seletor da US13
// persiste o contexto escolhido; o fallback mantem esta pagina testavel fora do shell protegido.
// A mesma lista traz o vinculo de quem consulta, que e a linha sem troca de papel.
interface OrganizacaoDoUsuario {
  vinculoId: string;
  papel: Papel;
  dataVinculo: string;
  organizacao: { id: string };
}

interface OrganizacoesDoUsuarioResponse {
  dados: OrganizacaoDoUsuario[];
}

// GET /users?busca= devolve os usuarios da organizacao (rota de compatibilidade, propriedades em
// ingles). A tela usa so os ids para filtrar as linhas, que trazem o vinculo e o papel.
interface UserSearchItem {
  id: string;
}

// Resultado da ultima busca concluida. O termo diz a qual digitacao ele responde.
interface ResultadoBusca {
  termo: string;
  ids: Set<string> | null;
  erro: string | null;
}

const ESPERA_BUSCA_MS = 300;
// Limite aceito pela API em `busca`; acima disso ela responde 400.
const LIMITE_BUSCA = 150;

const PAPEIS: Papel[] = ['CONSULTOR', 'TESOUREIRO'];

// Toda acao sobre um membro passa por uma confirmacao na propria linha. Trocar o papel tambem:
// um clique errado no select dava a um consultor o poder de tesoureiro na hora.
type Confirmacao =
  | { tipo: 'papel'; membroId: string; papel: Papel }
  | { tipo: 'inativar' | 'desvincular'; membroId: string };

const CONSEQUENCIA_DO_PAPEL: Record<Papel, string> = {
  TESOUREIRO:
    'Tesoureiro registra e corrige lançamentos e administra membros, categorias, metas e dados da organização.',
  CONSULTOR: 'Consultor só consulta lançamentos, extrato e metas, sem registrar nem alterar nada.',
};

export function MembersPage() {
  useTituloPagina('Membros');

  const escrita = podeEscrever();

  const [organizacaoId, setOrganizacaoId] = useState<string | null>(null);
  const [meuVinculoId, setMeuVinculoId] = useState<string | null>(null);
  const [membros, setMembros] = useState<Member[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [vinculando, setVinculando] = useState(false);
  const [erroVinculo, setErroVinculo] = useState<string | null>(null);

  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [processando, setProcessando] = useState(false);

  const [busca, setBusca] = useState('');
  const [resultadoBusca, setResultadoBusca] = useState<ResultadoBusca | null>(null);
  const termo = busca.trim();

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      setCarregando(true);
      setErro(null);

      try {
        const organizacoes =
          await apiRequest<OrganizacoesDoUsuarioResponse>('/users/me/organizacoes');
        const idPersistido = getOrganizationId();
        const atual =
          organizacoes.dados.find((item) => item.organizacao.id === idPersistido) ??
          organizacoes.dados[0];
        const id = atual?.organizacao.id ?? null;

        if (!id) {
          if (!cancelado) {
            setErro('Nenhuma organização vinculada à sua conta.');
            setCarregando(false);
          }
          return;
        }

        if (cancelado) return;
        setOrganizacaoId(id);
        setMeuVinculoId(atual?.vinculoId ?? null);

        const resposta = await apiRequest<MemberListResponse>(`/organizacoes/${id}/membros`);
        if (!cancelado) setMembros(resposta.dados);
      } catch (error) {
        if (!cancelado) {
          setErro(
            error instanceof ApiError ? error.message : 'Não foi possível carregar os membros',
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

  // US06: espera o usuario parar de digitar e consulta a API. Uma resposta atrasada de um termo
  // antigo e descartada pelo `cancelado`.
  useEffect(() => {
    if (!termo) return;

    let cancelado = false;

    const espera = window.setTimeout(() => {
      void (async () => {
        try {
          const usuarios = await apiRequest<UserSearchItem[]>(
            `/users?busca=${encodeURIComponent(termo)}`,
          );
          if (!cancelado) {
            setResultadoBusca({
              termo,
              ids: new Set(usuarios.map((usuario) => usuario.id)),
              erro: null,
            });
          }
        } catch (error) {
          if (!cancelado) {
            setResultadoBusca({
              termo,
              ids: null,
              erro:
                error instanceof ApiError ? error.message : 'Não foi possível buscar os membros',
            });
          }
        }
      })();
    }, ESPERA_BUSCA_MS);

    return () => {
      cancelado = true;
      window.clearTimeout(espera);
    };
  }, [termo]);

  async function handleVincular(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!organizacaoId) return;

    setVinculando(true);
    setErroVinculo(null);
    setMensagem(null);

    try {
      const novoMembro = await apiRequest<Member>(`/organizacoes/${organizacaoId}/membros`, {
        method: 'POST',
        body: { email },
      });

      setMembros((atual) => [...atual, novoMembro]);
      setMensagem(`${novoMembro.usuario.nome} agora faz parte da organização.`);
      setEmail('');
      // Um membro novo some da tela se uma busca antiga continuar filtrando a lista.
      limparBusca();
    } catch (error) {
      setErroVinculo(
        error instanceof ApiError ? error.message : 'Não foi possível vincular o usuário',
      );
    } finally {
      setVinculando(false);
    }
  }

  function escolherPapel(membro: Member, papel: Papel) {
    setConfirmacao(papel === membro.papel ? null : { tipo: 'papel', membroId: membro.id, papel });
  }

  async function executar(acao: () => Promise<string>, falha: string) {
    setProcessando(true);
    setErro(null);
    setMensagem(null);

    try {
      setMensagem(await acao());
      setConfirmacao(null);
    } catch (error) {
      setErro(error instanceof ApiError ? error.message : falha);
    } finally {
      setProcessando(false);
    }
  }

  function alterarPapel(membro: Member, papel: Papel) {
    return executar(async () => {
      const atualizado = await apiRequest<Member>(`/membros/${membro.id}/papel`, {
        method: 'PUT',
        body: { papel },
      });
      setMembros((atual) => atual.map((item) => (item.id === membro.id ? atualizado : item)));
      return `Papel de ${atualizado.usuario.nome} alterado para ${rotuloPapel(papel)}.`;
    }, 'Não foi possível alterar o papel');
  }

  function inativar(membro: Member) {
    return executar(async () => {
      await apiRequest(`/users/${membro.usuario.id}`, { method: 'DELETE' });
      setMembros((atual) =>
        atual.map((item) =>
          item.usuario.id === membro.usuario.id
            ? { ...item, usuario: { ...item.usuario, ativo: false } }
            : item,
        ),
      );
      return `A conta de ${membro.usuario.nome} foi inativada. O vínculo e os lançamentos históricos foram preservados.`;
    }, 'Não foi possível inativar o usuário');
  }

  // US11: desvincular tira a pessoa desta organizacao e preserva a conta e os lancamentos.
  // A API usa o id do vinculo (membro.id), nao o do usuario.
  function desvincular(membro: Member) {
    return executar(async () => {
      await apiRequest(`/membros/${membro.id}`, { method: 'DELETE' });
      setMembros((atual) => atual.filter((item) => item.id !== membro.id));
      return `${membro.usuario.nome} não faz mais parte da organização. Os lançamentos registrados continuam no extrato.`;
    }, 'Não foi possível desvincular o membro');
  }

  function renderConfirmacao(membro: Member, pendente: Confirmacao) {
    const nome = membro.usuario.nome;
    const comum = {
      processando,
      aoCancelar: () => setConfirmacao(null),
    };

    if (pendente.tipo === 'papel') {
      const rotulo = rotuloPapel(pendente.papel).toLowerCase();

      return (
        <ConfirmacaoAcao
          {...comum}
          pergunta={`Tornar ${nome} ${rotulo}?`}
          consequencia={CONSEQUENCIA_DO_PAPEL[pendente.papel]}
          rotuloConfirmar={`Tornar ${rotulo}`}
          rotuloProcessando="Alterando..."
          aoConfirmar={() => void alterarPapel(membro, pendente.papel)}
        />
      );
    }

    if (pendente.tipo === 'inativar') {
      return (
        <ConfirmacaoAcao
          {...comum}
          perigo
          pergunta={`Inativar a conta de ${nome}?`}
          consequencia="A pessoa deixa de entrar no Caixa Aberto. Ela continua na lista como conta inativa, e o vínculo e os lançamentos são preservados."
          rotuloConfirmar="Inativar conta"
          rotuloProcessando="Inativando..."
          aoConfirmar={() => void inativar(membro)}
        />
      );
    }

    return (
      <ConfirmacaoAcao
        {...comum}
        perigo
        pergunta={`Desvincular ${nome} desta organização?`}
        consequencia="A pessoa perde o acesso só a esta organização. A conta continua ativa e os lançamentos registrados permanecem no extrato."
        rotuloConfirmar="Desvincular"
        rotuloProcessando="Desvinculando..."
        aoConfirmar={() => void desvincular(membro)}
      />
    );
  }

  function handleBusca(valor: string) {
    setBusca(valor);
    if (!valor.trim()) setResultadoBusca(null);
  }

  function limparBusca() {
    handleBusca('');
  }

  // A tabela mostra so as linhas dos usuarios encontrados. Enquanto a resposta nao chega, vale o
  // resultado anterior, para a lista nao piscar a cada letra. Se a busca falha, mostra todos.
  const idsEncontrados = termo !== '' ? (resultadoBusca?.ids ?? null) : null;
  const membrosVisiveis = idsEncontrados
    ? membros.filter((membro) => idsEncontrados.has(membro.usuario.id))
    : membros;
  const buscando = termo !== '' && resultadoBusca?.termo !== termo;
  const erroBusca = resultadoBusca?.termo === termo ? resultadoBusca.erro : null;

  return (
    <main data-largura="ampla">
      <div className="cabecalho-pagina">
        <div>
          <h1>Membros</h1>
          <p className="cabecalho-pagina__apoio">
            Quem tem acesso à organização e o papel de cada um.
          </p>
        </div>
        {escrita && (
          <Link className="acao" to="/organizacao/membros/novo">
            Cadastrar usuário
          </Link>
        )}
      </div>

      {escrita && (
        <form onSubmit={handleVincular}>
          <fieldset className="filtros">
            <legend>Vincular membro</legend>

            <div className="filtros__campos">
              <label>
                E-mail do usuário
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="pessoa@exemplo.com"
                  required
                />
              </label>

              <button type="submit" disabled={vinculando || !organizacaoId}>
                {vinculando ? 'Vinculando...' : 'Vincular'}
              </button>
            </div>

            {erroVinculo && <small role="alert">{erroVinculo}</small>}
          </fieldset>
        </form>
      )}

      {escrita && (
        <fieldset className="filtros">
          <legend>Buscar membro</legend>

          <div className="filtros__campos">
            <label>
              Nome ou e-mail
              <input
                type="search"
                value={busca}
                onChange={(event) => handleBusca(event.target.value)}
                placeholder="Ex.: maria"
                maxLength={LIMITE_BUSCA}
              />
            </label>

            <button
              type="button"
              data-variante="secundario"
              onClick={limparBusca}
              disabled={busca === ''}
            >
              Limpar
            </button>
          </div>

          {buscando && <small>Buscando...</small>}
          {erroBusca && <small role="alert">{erroBusca}</small>}
        </fieldset>
      )}

      {/* Inativar e desvincular tiram o acesso de jeitos diferentes, e os dois botoes ficam lado a
          lado. A legenda diz a diferenca antes do clique, e a confirmacao repete. */}
      {escrita && (
        <p className="membros__legenda">
          <strong>Desvincular</strong> tira a pessoa só desta organização.{' '}
          <strong>Inativar conta</strong> bloqueia o acesso dela ao Caixa Aberto inteiro.
        </p>
      )}

      {mensagem && <p role="status">{mensagem}</p>}
      {erro && <p role="alert">{erro}</p>}

      {!carregando && membros.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum membro vinculado"
          descricao="Ainda não há membros ativos nesta organização."
        />
      ) : !carregando && membrosVisiveis.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum membro encontrado"
          descricao="Nenhum membro combina com a busca. Tente outro trecho do nome ou do e-mail."
        />
      ) : (
        <TabelaRolavel titulo="Membros da organização" cartoes>
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Papel</th>
                <th>Vínculo desde</th>
                <th>Situação</th>
                {escrita && <th>Ações</th>}
              </tr>
            </thead>
            {carregando ? (
              <TabelaEsqueleto colunas={escrita ? 6 : 5} />
            ) : (
              <tbody>
                {membrosVisiveis.map((membro) => {
                  // O proprio papel e dado por outro tesoureiro; a API recusa a troca.
                  const ehVoce = membro.id === meuVinculoId;
                  const pendente = confirmacao?.membroId === membro.id ? confirmacao : null;

                  return (
                    <tr key={membro.id}>
                      <td data-coluna="texto" data-campo="nome">
                        {membro.usuario.nome}
                        {ehVoce && <span className="membro__voce"> (você)</span>}
                        {!membro.usuario.ativo && (
                          <span className="membro__voce"> (conta inativa)</span>
                        )}
                      </td>
                      <td data-coluna="texto" data-campo="email">
                        {membro.usuario.email}
                      </td>
                      <td data-coluna="texto" data-campo="papel">
                        {escrita && !ehVoce ? (
                          <select
                            value={pendente?.tipo === 'papel' ? pendente.papel : membro.papel}
                            disabled={processando && pendente !== null}
                            onChange={(event) => escolherPapel(membro, event.target.value as Papel)}
                            aria-label={`Papel de ${membro.usuario.nome}`}
                          >
                            {PAPEIS.map((papel) => (
                              <option key={papel} value={papel}>
                                {rotuloPapel(papel)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="etiqueta">{rotuloPapel(membro.papel)}</span>
                        )}
                      </td>
                      <td data-coluna="texto" data-campo="vinculo" data-rotulo="Vínculo desde">
                        {formatarData(membro.dataVinculo)}
                      </td>
                      <td data-coluna="texto" data-campo="situacao" data-rotulo="Situação">
                        <span className="etiqueta">
                          {membro.usuario.ativo ? 'Ativa' : 'Inativa'}
                        </span>
                      </td>
                      {escrita && (
                        <td data-coluna="acao" data-campo="acoes" data-rotulo="Ações">
                          {pendente ? (
                            renderConfirmacao(membro, pendente)
                          ) : (
                            <div className="acoes">
                              <Link
                                className="acao"
                                data-variante="secundario"
                                to={`/organizacao/membros/${membro.usuario.id}/editar`}
                              >
                                Editar
                              </Link>
                              {!ehVoce && membro.usuario.ativo && (
                                <button
                                  type="button"
                                  data-variante="perigo"
                                  onClick={() =>
                                    setConfirmacao({ tipo: 'inativar', membroId: membro.id })
                                  }
                                >
                                  Inativar conta
                                </button>
                              )}
                              {!ehVoce && (
                                // So inativar fica vermelho: desvincular tira a pessoa so desta
                                // organizacao e se desfaz cadastrando o vinculo de novo.
                                <button
                                  type="button"
                                  data-variante="secundario"
                                  onClick={() =>
                                    setConfirmacao({ tipo: 'desvincular', membroId: membro.id })
                                  }
                                >
                                  Desvincular
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </TabelaRolavel>
      )}
    </main>
  );
}
