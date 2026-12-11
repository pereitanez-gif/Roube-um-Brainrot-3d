# Checklist de testes

## Build visual
- [ ] Abrir `public/index.html` em Chrome/Firefox atualizado.
- [ ] Confirmar que aparecem 15 bases numeradas e que todas começam vazias.
- [ ] Confirmar que não há NPCs, bots ou ladrões controlados pelo jogo.
- [ ] Verificar cobertura e paredes das bases em desktop e celular.
- [ ] Andar com WASD ou joystick e observar braços/pernas animados.
- [ ] Confirmar que o taco começa invisível e alterna pelo slot 1/F.
- [ ] Comprar um Brainrot na esteira e observar sua animação idle.

## Backend e ADMIN
- [ ] Configurar `.env` seguindo README e iniciar `npm start`.
- [ ] Abrir o jogo por `http://localhost:3000`.
- [ ] Confirmar que o indicador de backend responde em `/api/health`.
- [ ] Fazer login ADMIN com usuário e senha configurados localmente.

## Ainda não validado / não pronto para produção
- Multiplayer cliente-a-cliente (não integrado).
- Reserva e sincronização das bases com jogadores reais no frontend.
- Economia/inventário/roubo autoritativos no servidor.
- Segurança completa de identidade e testes de carga.
