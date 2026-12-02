# Meu Dia

Aplicativo pessoal para organizar a rotina: **Hoje**, **Agenda**, **Compras** e **Planejamento**.
É uma PWA (instalável, funciona offline) feita com React, TypeScript e Vite. Não tem servidor nem custo: os dados ficam
no IndexedDB do navegador, criptografados, e só abrem com usuário e senha.

## Rodar no computador

```bash
npm install
npm run dev        # desenvolvimento: http://localhost:5173
npm run build      # build de produção em dist/
npm run preview    # testa o build (o service worker só vale no build)
```

Requer Node 18 ou mais novo.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (por exemplo `meu-dia`) e envie este projeto para a branch `main`.
2. No repositório, abra **Settings → Pages** e, em **Source**, escolha **GitHub Actions**.
3. Cada envio para `main` roda `.github/workflows/deploy.yml`, que compila e publica.
   Acompanhe na aba **Actions**.
4. O endereço fica em `https://SEU-USUARIO.github.io/meu-dia/`. Não é preciso configurar o nome do repositório:
   o projeto usa caminhos relativos e funciona em qualquer subcaminho.

## Instalar pelo endereço publicado

Abra o endereço no celular ou no computador (e deixe carregar uma vez, com internet).

- **iPhone/iPad (Safari):** Compartilhar → *Adicionar à Tela de Início*.
- **Android (Chrome):** menu ⋮ → *Instalar aplicativo* (ou o botão **Instalar aplicativo** em Ajustes).
- **Computador (Chrome/Edge):** ícone de instalar na barra de endereço.

## Segurança

- Na primeira abertura a pessoa cria **usuário e senha** (mínimo 8 caracteres). Eles não são guardados: servem para derivar
  a chave (PBKDF2-SHA256, 600 mil iterações) que criptografa tudo com AES-GCM 256. O IndexedDB só contém dados cifrados.
- **Não existe "esqueci a senha"**: sem servidor, ninguém recupera os dados. O caminho é o backup criptografado.
- Por padrão o login fica **mantido no aparelho** (opção "Manter conectado neste aparelho", desligável em Ajustes e na tela de entrada): a chave, que não pode ser exportada, fica no IndexedDB e o app abre sem pedir a senha. Com a opção desligada, o app bloqueia sozinho após 15 min sem uso ou 5 min em segundo plano. **Sair agora** apaga a chave guardada. Mantido o login, quem abrir o app nesse aparelho vê os dados: use só em aparelho seu, com bloqueio de tela.
- Há botão de cadeado e troca de usuário/senha em Ajustes.
- Tentativas erradas ficam mais lentas (freio na interface). A proteção real é a força da senha: prefira frases longas.
- O backup JSON também sai criptografado e só abre com o usuário e a senha da época em que foi gerado.
- A página usa Content-Security-Policy restritiva e nenhum serviço externo.
- Limite: protege os dados em repouso no aparelho. Não protege contra um aparelho já infectado ou contra alguém que veja a
  senha sendo digitada.

## Dados e backup

Os dados ficam só naquele navegador e aparelho. Em **Ajustes** há **Exportar backup** e **Restaurar backup** (JSON criptografado).
Limpar os dados do site no navegador apaga tudo; faça backups de vez em quando.
Atualizar a versão publicada não apaga os dados.

## Avisos (notificações)

Como não há servidor, os avisos só tocam enquanto o app está aberto e desbloqueado (inclusive em segundo plano, se o aparelho permitir). Por padrão a notificação diz só "Você tem um lembrete", sem o texto.
Ao reabrir, os lembretes vencidos aparecem na hora na tela Hoje. No iPhone, avisos só funcionam com o app instalado.
