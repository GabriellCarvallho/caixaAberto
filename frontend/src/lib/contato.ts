// E-mail do projeto, o mesmo que envia o link de redefinicao de senha. Quem quer usar o Caixa
// Aberto com um grupo novo escreve para ele, e a equipe cria a conta de tesoureiro.
export const EMAIL_CONTATO = 'caixaaberto.ifpb@gmail.com';

export const LINK_PEDIDO_DE_ACESSO = `mailto:${EMAIL_CONTATO}?subject=${encodeURIComponent(
  'Acesso ao Caixa Aberto',
)}`;
