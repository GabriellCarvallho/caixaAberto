import { useState } from 'react';
import { Link } from 'react-router-dom';

import { TransactionForm } from '../components/TransactionForm';
import { caminhoDaListagem } from '../lib/listagemLancamentos';
import { useTituloPagina } from '../lib/useTituloPagina';

export function NewOutflowPage() {
  useTituloPagina('Registrar saída');

  const [criadoId, setCriadoId] = useState<string | null>(null);

  return (
    <main>
      <div className="cabecalho-pagina">
        <div>
          <h1>Registrar saída</h1>
          <p className="cabecalho-pagina__apoio">
            Todo valor que sai do caixa, com comprovante sempre que houver.
          </p>
        </div>
      </div>

      <TransactionForm
        tipo="SAIDA"
        onCriado={(lancamento) => setCriadoId(lancamento.id)}
        cancelarPara={caminhoDaListagem()}
      />

      {/* O formulario ja se limpa para o proximo registro; a mensagem leva ao que foi salvo. */}
      {criadoId && (
        <p role="status">
          Saída registrada com sucesso. <Link to={`/lancamentos/${criadoId}`}>Ver lançamento</Link>
        </p>
      )}
    </main>
  );
}
