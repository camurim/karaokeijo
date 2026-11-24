#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Karaokeijo Desktop - Script de Build Facilitado (Tauri v2 - Linux)
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

MODE="release"
BUNDLES=""
API_URL=""
REFRESH_ICONS=false
SKIP_INSTALL=false

print_help() {
  cat <<'EOF'
Uso: ./scripts/build-desktop.sh [opções]

Opções:
  --dev                 Inicia o app desktop em modo desenvolvimento (hot-reload)
  --debug               Gera build desktop de debug (mais rápido, sem otimização)
  --bundles <lista>     Formatos de pacote separados por vírgula (ex: deb,appimage,rpm)
  --api-url <url>       Define VITE_API_URL padrão embutida no build (ex: http://192.168.0.10:8000)
  --refresh-icons       Regenera os ícones nativos a partir de public/icon.jpg antes do build
  --skip-install        Não executa npm install automaticamente
  -h, --help            Exibe esta ajuda

Exemplos:
  ./scripts/build-desktop.sh
  ./scripts/build-desktop.sh --bundles deb,appimage
  ./scripts/build-desktop.sh --api-url http://192.168.0.10:8000 --bundles deb
  ./scripts/build-desktop.sh --dev
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dev)
      MODE="dev"
      shift
      ;;
    --debug)
      MODE="debug"
      shift
      ;;
    --bundles)
      BUNDLES="${2:-}"
      shift 2
      ;;
    --api-url)
      API_URL="${2:-}"
      shift 2
      ;;
    --refresh-icons)
      REFRESH_ICONS=true
      shift
      ;;
    --skip-install)
      SKIP_INSTALL=true
      shift
      ;;
    -h|--help)
      print_help
      exit 0
      ;;
    *)
      echo "Erro: opção desconhecida '$1'" >&2
      echo "Use --help para ver as opções disponíveis." >&2
      exit 1
      ;;
  esac
done

# Carrega ambiente Cargo/Rust se instalado no padrão rustup
if [[ -f "${HOME}/.cargo/env" ]]; then
  # shellcheck disable=SC1091
  source "${HOME}/.cargo/env"
fi

echo "==> Verificando ferramentas necessárias..."
for cmd in node npm cargo rustc; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Erro: '$cmd' não encontrado no PATH." >&2
    exit 1
  fi
done

echo "    Node:  $(node --version)"
echo "    npm:   $(npm --version)"
echo "    Rust:  $(rustc --version)"

cd "${FRONTEND_DIR}"

if [[ "${SKIP_INSTALL}" == false && ! -d "node_modules" ]]; then
  echo "==> Instalando dependências Node (npm install)..."
  npm install
fi

if [[ "${REFRESH_ICONS}" == true || ! -f "src-tauri/icons/128x128.png" ]]; then
  if [[ -f "public/icon.jpg" ]]; then
    echo "==> Gerando ícones nativos a partir de public/icon.jpg..."
    npx tauri icon public/icon.jpg
  else
    echo "Aviso: public/icon.jpg não encontrado; pulando geração de ícones." >&2
  fi
fi

if [[ -n "${API_URL}" ]]; then
  export VITE_API_URL="${API_URL}"
  echo "==> VITE_API_URL definida para: ${VITE_API_URL}"
fi

if [[ "${MODE}" == "dev" ]]; then
  echo "==> Iniciando Karaokeijo Desktop em modo desenvolvimento..."
  exec npx tauri dev
fi

TAURI_ARGS=("build")
if [[ "${MODE}" == "debug" ]]; then
  TAURI_ARGS+=("--debug")
fi
if [[ -n "${BUNDLES}" ]]; then
  TAURI_ARGS+=("--bundles" "${BUNDLES}")
fi

echo "==> Iniciando build nativo Tauri (${MODE})..."
npx tauri "${TAURI_ARGS[@]}"

TARGET_PROFILE="release"
if [[ "${MODE}" == "debug" ]]; then
  TARGET_PROFILE="debug"
fi

BUNDLE_DIR="${FRONTEND_DIR}/src-tauri/target/${TARGET_PROFILE}/bundle"
BIN_PATH="${FRONTEND_DIR}/src-tauri/target/${TARGET_PROFILE}/karaokeijo"

echo ""
echo "=============================================================================="
echo " Build concluído com sucesso!"
echo "=============================================================================="
if [[ -f "${BIN_PATH}" ]]; then
  echo "Binário executável:"
  ls -lh "${BIN_PATH}"
fi
if [[ -d "${BUNDLE_DIR}" ]]; then
  echo ""
  echo "Pacotes gerados em ${BUNDLE_DIR}:"
  find "${BUNDLE_DIR}" -maxdepth 2 -type f \( -name "*.deb" -o -name "*.rpm" -o -name "*.AppImage" \) -exec ls -lh {} + || true
fi
