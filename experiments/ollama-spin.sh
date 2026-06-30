#!/usr/bin/env bash
#
# ollama-spin.sh — take Ollama for a spin on a 2019 Intel MacBook Pro (16 GB, CPU-only).
#
# Tuned for: no Meta/Llama models; European (Mistral) + Chinese (Qwen) + Google (Gemma).
# Everything runs locally on the CPU — usable, just not instant.
#
# Usage:
#   ./ollama-spin.sh              # uses the default model (Mistral 7B)
#   ./ollama-spin.sh qwen2.5:7b   # or pick another tag below
#
# Meta-free models that fit comfortably in ~16 GB on CPU:
#   mistral       European  (Mistral 7B, ~4.4 GB)   <- default
#   qwen2.5:7b    Chinese   (Alibaba Qwen 7B, ~4.7 GB)
#   gemma2:9b     Google    (Gemma 2 9B, ~5.4 GB)
#   qwen2.5:14b   Chinese   (~9 GB — fits but slow on CPU; only if patient)

set -euo pipefail

MODEL="${1:-mistral}"

# 1. Install Ollama if it isn't already present (Homebrew on Mac).
if ! command -v ollama >/dev/null 2>&1; then
  echo "==> Ollama not found. Installing via Homebrew..."
  if command -v brew >/dev/null 2>&1; then
    brew install ollama
  else
    echo "Homebrew not found. Install the app from https://ollama.com/download instead, then re-run."
    exit 1
  fi
fi

# 2. Make sure the background server is running (the app or `ollama serve`).
if ! curl -fsS http://localhost:11434/api/version >/dev/null 2>&1; then
  echo "==> Starting the Ollama server in the background..."
  ollama serve >/tmp/ollama-serve.log 2>&1 &
  # give it a moment to come up
  for _ in $(seq 1 10); do
    curl -fsS http://localhost:11434/api/version >/dev/null 2>&1 && break
    sleep 1
  done
fi

echo "==> Server is up: $(curl -fsS http://localhost:11434/api/version)"

# 3. Pull + warm the model (downloads once, then caches on disk).
echo "==> Pulling model: $MODEL  (first run downloads several GB)"
ollama pull "$MODEL"

# 4. Spin #1 — the native Ollama API.
echo
echo "==> Native API (/api/generate):"
curl -fsS http://localhost:11434/api/generate -d "{
  \"model\": \"$MODEL\",
  \"prompt\": \"In one sentence, what are you and where are you running?\",
  \"stream\": false
}" | python3 -c 'import sys,json; print(json.load(sys.stdin)["response"])'

# 5. Spin #2 — the OpenAI-COMPATIBLE API. This is the important one:
#    same request shape as OpenAI / OpenRouter, so experiment #2 is a one-URL swap.
echo
echo "==> OpenAI-compatible API (/v1/chat/completions):"
curl -fsS http://localhost:11434/v1/chat/completions -d "{
  \"model\": \"$MODEL\",
  \"messages\": [{\"role\":\"user\",\"content\":\"Write a two-line haiku about running an LLM on a laptop.\"}]
}" | python3 -c 'import sys,json; print(json.load(sys.stdin)["choices"][0]["message"]["content"])'

echo
echo "==> Done. Useful next commands:"
echo "    ollama list          # models you've downloaded"
echo "    ollama ps            # what's loaded in RAM right now"
echo "    ollama run $MODEL    # interactive chat (type /bye to exit)"
