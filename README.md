# Roube um Brainrot 3D — build visual avançada

## O que esta build já entrega
- Mapa com **15 bases** posicionadas no cenário.
- Todas as bases começam **vazias**. Não há bots, NPCs ladrões nem personagens falsos ocupando bases.
- Bases com paredes, placas de identificação e cobertura.
- Personagem com animação procedural de caminhada.
- Taco começa guardado/invisível; toque no slot 1 ou tecla F alterna equipar/desequipar.
- Brainrots com animação idle (flutuação/balanço), esteira de compra e economia local.
- Raridade Incomum no catálogo e conjunto expandido de mutações.
- Botão ADMIN visível no HUD, com formulário de login que chama a rota segura do backend.
- Backend Node/Express/Socket.IO/SQLite e endpoints administrativos preparados.

## Limites importantes — leia antes de publicar
Esta é uma **build avançada de protótipo**, não um jogo multiplayer pronto para produção. A página ainda executa a economia e o inventário localmente; o cliente não está integrado ao Socket.IO para sincronizar avatares, compras, roubos e bases de jogadores entre dispositivos. O endpoint de compra do servidor também precisa de um catálogo autoritativo completo antes de ser usado. Portanto, o contador de jogadores reais só mostra dados quando o backend está ativo; ele não cria bots.

O roubo entre bases de outros jogadores foi desativado nesta build para não simular jogadores inexistentes. A mecânica multiplayer de roubo deve ser reintroduzida depois da sincronização e validação server-side.

## Como abrir
- Para testar somente o jogo local, abra `public/index.html` em um navegador moderno.
- Para ativar o servidor e a tela de login ADMIN, use Node.js 20+:

```bash
cd server
npm install
cp .env.example .env
```

Edite `.env`:
- `JWT_SECRET`: gere uma chave longa e aleatória.
- `ADMIN_USERNAME`: nome do administrador (padrão `owner`).
- `ADMIN_PASSWORD_HASH`: hash bcrypt da senha administrativa.
- `PUBLIC_ORIGIN`: origem do site; em teste local, `http://localhost:3000`.

Gere o hash localmente depois de instalar dependências. O comando pede que você substitua `SUA_SENHA_FORTE` pela senha desejada **no seu próprio terminal**:

```bash
node -e "import('bcryptjs').then(async b=>console.log(await b.hash('SUA_SENHA_FORTE', 12)))"
```

Cole o resultado em `ADMIN_PASSWORD_HASH`. Não coloque a senha em HTML, JavaScript público, repositório ou mensagem pública. Como a senha administrativa foi compartilhada durante a conversa, troque-a antes de colocar o jogo online.

Inicie:

```bash
npm start
```

Abra `http://localhost:3000`. O banco SQLite é criado em `server/game.sqlite`.

## Arquivos
- `public/index.html` — jogo e interface.
- `server/server.js` — backend inicial e endpoints de administração.
- `server/.env.example` — modelo de configuração sem segredos.
- `TESTES.md` — checklist manual e limitações conhecidas.

## Próximas tarefas para produção
1. Integrar Socket.IO ao cliente e renderizar avatares reais remotos.
2. Autenticar jogadores e vincular cada sessão a uma das 15 bases no servidor.
3. Migrar saldo, renda, compra, inventário, mutações, roubo e renascimento para transações autoritativas.
4. Completar painel ADMIN (ações de gestão, eventos e auditoria) e proteger rotas com autorização.
5. Testar com dois ou mais celulares/navegadores, reconexão, concorrência e persistência.
