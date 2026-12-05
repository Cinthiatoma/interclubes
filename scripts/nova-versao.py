#!/usr/bin/env python3
"""Meus Jogos: marca uma versão nova do app (const APPV em jogos/index.html).

Rode antes do commit sempre que jogos/index.html mudar:
    python3 scripts/nova-versao.py
O app aberto no celular compara o APPV e recarrega sozinho quando ele muda.
"""
import pathlib, re, time

arq = pathlib.Path(__file__).resolve().parent.parent / 'jogos' / 'index.html'
txt = arq.read_text(encoding='utf-8')
novo, n = re.subn(r"const APPV = '\d+';", f"const APPV = '{int(time.time())}';", txt, count=1)
if n != 1:
    raise SystemExit('Não achei "const APPV = ..." em jogos/index.html')
arq.write_text(novo, encoding='utf-8')
print('APPV atualizado em', arq)
