#!/usr/bin/env bash
# DigitalOcean publica HRBOT desde la rama "produccion", no desde "main".
# Este paso lleva "main" a "produccion" solo si cambió algo del servidor:
# publicar reinicia HRBOT, saca a todos del panel y puede cortar una entrevista.
#
# Compara contra lo que está publicado, no contra el último cambio: si una
# corrida falla, la siguiente se pone al día sola.
set -euo pipefail

git fetch -q origin main produccion
main=$(git rev-parse origin/main)
publicado=$(git rev-parse origin/produccion)

if ! git merge-base --is-ancestor "$publicado" "$main"; then
  echo "::error::\"produccion\" tiene algo que no está en \"main\". No se publicó nada."
  exit 1
fi

# Lo que no es del servidor. Todo lo demás se publica, aunque haya dudas.
cambios=$(git diff --name-only "$publicado" "$main" -- . ':(exclude)mobile/**' ':(exclude).github/**')

if [ -z "$cambios" ]; then
  echo "Nada del servidor cambió: HRBOT sigue sin reiniciarse."
  exit 0
fi

echo "Cambió el servidor, se publica ${main:0:7}:"
echo "$cambios"
git push origin "$main:refs/heads/produccion"
