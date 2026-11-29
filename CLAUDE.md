# Portefólio Ribeiro-MD

Site estático (HTML/CSS/JS à mão, sem build) em PT/EN. Publicado no GitHub Pages
(ribeiro-md.github.io) e no Vercel (projeto `ribeiromd` → ribeiromd.vercel.app).
Repo: Ribeiro-MD/Ribeiro-MD.github.io, ramo `main`.

## Onde está cada coisa
- `index.html`: página toda (CSS no `<style>`, JS no fim). Secções: `#inicio`, `#projetos`,
  `#competencias`, `#github`, `#contactos`.
- `projetos.js`: `window.PROJETOS`, os dados dos cartões. O formato de cada entrada está
  explicado no comentário do topo. Para adicionar um projeto, copia uma entrada.
- `img/`: fotos e logos; `img/capas/` para as capturas dos cartões.
- Subpáginas de projetos web: `ASCIIartDMR/`, `CidadeCommits/`, `CurseForgeStats/`, `Deskstats/`,
  `KBMacroWebPage/`, `Kick-Notifier-Web/`, `TwitterTweaks/`.
- `CidadeCommits/gerar.py`: gera `CidadeCommits/dados/*.json` a partir de `repos.json`
  (clona os repos com o `gh`). Corre-se com `python3 CidadeCommits/gerar.py`.

## Dados que vêm de fora (no JS do index)
- Gráfico de contribuições: github-contributions-api.jogruber.de. Se falhar, a caixa fica escondida.
- Bio do perfil: api.github.com/users/Ribeiro-MD → `#gh-bio`. Vem da bio do GitHub; o
  utilizador NÃO quer que se tire do código.
- Downloads CurseForge: primeiro `DMRCFStatus/historico.js`, depois api.cfwidget.com; se
  falhar, fica o número escrito no HTML. Downloads do Modrinth: api.modrinth.com.
- Idioma: spans `lang="pt"`/`lang="en"`, escolha guardada em `localStorage.lang`;
  `window.aoMudarIdioma[]` para atualizar textos gerados em JS.
- Hash na URL abre uma aba diretamente (`#apps`, `#minecraft`, `#mods`...).

## Regras
- Correr: abrir `index.html` ou `python3 -m http.server`. Não há testes.
- Commit por cada mudança (título + descrição, sem coautores). Push só quando pedir.
- Cuidado ao editar o JS: há vários blocos `(function () { var USER = "Ribeiro-MD"; ...` com
  o mesmo início. Confirma o diff antes do commit.
- Não commitar `.env.local`, `.vercel/` nem `graphify-out/` (gerado pelo graphify).
- As versões experimentais do portefólio estão em `~/Desktop/portefolio-impeccable`, não aqui.
