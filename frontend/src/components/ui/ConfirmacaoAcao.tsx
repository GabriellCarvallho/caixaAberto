import { useEffect, useRef } from 'react';

interface ConfirmacaoAcaoProps {
  // A pergunta diz o que vai acontecer e com quem: "Desvincular Maria desta organização?".
  pergunta: string;
  // O que muda depois de confirmar, inclusive o que nao tem volta.
  consequencia?: string;
  rotuloConfirmar: string;
  rotuloProcessando: string;
  processando: boolean;
  // Acao destrutiva leva o botao vermelho; troca de papel ou de estado usa o botao normal.
  perigo?: boolean;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}

// Confirmacao na propria tela, no lugar do botao que a abriu. Substitui o window.confirm, que tem
// aparencia diferente em cada navegador e nao explica a consequencia com o mesmo cuidado. O foco
// vai para Cancelar, a escolha segura, para um Enter apressado nao confirmar nada.
export function ConfirmacaoAcao({
  pergunta,
  consequencia,
  rotuloConfirmar,
  rotuloProcessando,
  processando,
  perigo = false,
  aoConfirmar,
  aoCancelar,
}: ConfirmacaoAcaoProps) {
  const cancelarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelarRef.current?.focus();
  }, []);

  return (
    <div className="confirmacao" role="group" aria-label={pergunta}>
      <p className="confirmacao__texto">
        <strong>{pergunta}</strong>
        {consequencia && <> {consequencia}</>}
      </p>
      <div className="acoes">
        <button
          type="button"
          data-variante={perigo ? 'perigo' : undefined}
          disabled={processando}
          onClick={aoConfirmar}
        >
          {processando ? rotuloProcessando : rotuloConfirmar}
        </button>
        <button
          ref={cancelarRef}
          type="button"
          data-variante="secundario"
          disabled={processando}
          onClick={aoCancelar}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
