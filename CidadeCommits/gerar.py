#!/usr/bin/env python3
"""Gera os dados da Cidade de Commits.

Para cada repo em repos.json faz um clone --bare (com o gh, por isso
funciona com repos privados) para uma cache e lê o histórico com
git log --numstat. Escreve dados/<id>.json e dados/indice.json.

Uso: python3 CidadeCommits/gerar.py [--cache DIR]
"""
import argparse, json, os, re, subprocess, sys, unicodedata
from pathlib import Path

AQUI = Path(__file__).resolve().parent
SEP = "\x1e"  # separa commits no git log

def corre(*args, cwd=None):
    return subprocess.run(args, cwd=cwd, check=True, capture_output=True, text=True).stdout

def slug(txt):
    txt = unicodedata.normalize("NFKD", txt).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", txt.lower()).strip("-")

def clonar(repo, cache):
    destino = cache / (repo.replace("/", "__") + ".git")
    if destino.exists():
        corre("git", "fetch", "-q", "--prune", "origin", "+refs/heads/*:refs/heads/*", cwd=destino)
    else:
        corre("gh", "repo", "clone", repo, str(destino), "--", "--bare", "-q")
    return destino

def renomeacao(caminho):
    """'a/{x => y}/f' ou 'x => y' -> (antigo, novo); sem renomeação -> (None, caminho)."""
    m = re.match(r"^(.*)\{(.*) => (.*)\}(.*)$", caminho)
    if m:
        pre, a, b, pos = m.groups()
        junta = lambda meio: re.sub(r"/+", "/", f"{pre}{meio}{pos}").lstrip("/")
        return junta(a), junta(b)
    if " => " in caminho:
        a, b = caminho.split(" => ", 1)
        return a, b
    return None, caminho

def ler_historico(git_dir, mensagens):
    # Só o ramo principal, do mais antigo para o mais recente, sem merges
    # -M: um ficheiro renomeado continua a ser o mesmo prédio
    log = corre("git", "log", "HEAD", "--reverse", "--no-merges", "-M",
                f"--format={SEP}%H%x00%at%x00%s", "--numstat", cwd=git_dir)
    ficheiros, indice, commits = [], {}, []
    for bloco in log.split(SEP)[1:]:
        cab, _, corpo = bloco.partition("\n")
        h, t, msg = cab.split("\x00", 2)
        mud = []
        for linha in corpo.splitlines():
            partes = linha.split("\t")
            if len(partes) != 3:
                continue
            add, rem, caminho = partes
            antigo, caminho = renomeacao(caminho)
            binario = add == "-"
            add = 0 if binario else int(add)
            rem = 0 if binario else int(rem)
            if antigo is not None and antigo in indice:
                fi = indice.pop(antigo)
                indice[caminho] = fi
                ficheiros[fi] = caminho
            elif caminho not in indice:
                indice[caminho] = len(ficheiros)
                ficheiros.append(caminho)
            mud.append([indice[caminho], add, rem])
        if not mud:
            continue
        c = {"h": h[:7], "t": int(t), "f": mud}
        if mensagens:
            c["m"] = msg[:140]
        commits.append(c)

    # Ficheiros que existem no fim (os outros foram apagados pelo caminho)
    vivos = set(corre("git", "ls-tree", "-r", "--name-only", "HEAD", cwd=git_dir).splitlines())
    apagados_em = {}
    for i, c in enumerate(commits):
        for fi, add, rem in c["f"]:
            apagados_em[fi] = i  # último commit que mexeu no ficheiro
    mortos = {fi: i for fi, i in apagados_em.items() if ficheiros[fi] not in vivos}
    for fi, i in mortos.items():
        for m in commits[i]["f"]:
            if m[0] == fi:
                m.append(1)  # 4.º campo = ficheiro apagado neste commit
    return ficheiros, commits

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.expanduser("~/.cache/cidade-commits"))
    args = ap.parse_args()
    cache = Path(args.cache); cache.mkdir(parents=True, exist_ok=True)
    cfg = json.loads((AQUI / "repos.json").read_text())
    saida = AQUI / "dados"; saida.mkdir(exist_ok=True)
    indice = []
    for r in cfg["repos"]:
        print(f"· {r['repo']}", file=sys.stderr)
        try:
            git_dir = clonar(r["repo"], cache)
            ficheiros, commits = ler_historico(git_dir, r.get("mensagens", True))
        except subprocess.CalledProcessError as e:
            print(f"  falhou: {e.stderr.strip()}", file=sys.stderr)
            continue
        rid = slug(r["nome"])
        dados = {"nome": r["nome"], "repo": r["repo"], "ficheiros": ficheiros, "commits": commits}
        (saida / f"{rid}.json").write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")))
        indice.append({"id": rid, "nome": r["nome"], "repo": r["repo"],
                       "commits": len(commits), "ficheiros": len(ficheiros),
                       "inicio": commits[0]["t"] if commits else 0,
                       "fim": commits[-1]["t"] if commits else 0})
        print(f"  {len(commits)} commits, {len(ficheiros)} ficheiros", file=sys.stderr)
    (saida / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    main()
