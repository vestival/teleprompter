#!/bin/bash
# Build the image on nuc02's buildkit, push it to the nuc02 registry, apply the manifests and wait for the rollout.
set -euo pipefail
cd "$(dirname "$0")/.."
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/nuc02-config}"
TAG="$(git rev-parse --short HEAD)"
IMAGE="nuc02:30500/teleprompter:${TAG}"

echo "[1/3] build + push ${IMAGE}"
buildctl --addr tcp://nuc02:30501 build \
  --frontend dockerfile.v0 --local context=. --local dockerfile=. \
  --output "type=image,name=${IMAGE},push=true,registry.insecure=true"

echo "[2/3] apply manifests"
sed "s|\${IMAGE}|${IMAGE}|" deploy/k8s/teleprompter.yaml | kubectl apply -f -

echo "[3/3] rollout"
kubectl -n teleprompter rollout status deployment/teleprompter --timeout=180s
