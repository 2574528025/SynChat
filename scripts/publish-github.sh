#!/usr/bin/env bash
# Publish SynChat to GitHub: create repo, push main, create v1.0.0 release with assets.
# Usage: GITHUB_TOKEN=<PAT with repo scope> ./publish-github.sh [path/to/APK] [path/to/Windows.zip]
# The token is never written to disk or printed.

set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
USER="${GITHUB_USER:-2574528025}"
REPO="${GITHUB_REPO:-SynChat}"
TAG="${GITHUB_TAG:-v1.0.0}"
TOKEN="${GITHUB_TOKEN:-}"
TMP_REPO="$ROOT/.publish_repo.json"
TMP_RELEASE="$ROOT/.publish_release.json"
trap 'rm -f "$TMP_REPO" "$TMP_RELEASE"' EXIT

if [ -z "$TOKEN" ]; then
  echo "ERROR: set GITHUB_TOKEN to a Personal Access Token with 'repo' scope." >&2
  exit 1
fi

API="https://api.github.com"
AUTH=(-u "${USER}:${TOKEN}")

echo "[publish] Checking repository ${USER}/${REPO}..."
HTTP=$(curl -s -o "$TMP_REPO" -w "%{http_code}" --max-time 30 "${AUTH[@]}" "$API/repos/${USER}/${REPO}")
if [ "$HTTP" = "404" ]; then
  echo "[publish] Creating repository..."
  curl -fsS --max-time 30 "${AUTH[@]}" -X POST -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" "$API/user/repos" \
    -d "{\"name\":\"${REPO}\",\"description\":\"基于 Syncthing 的聊天式跨网文件互传（Windows Electron + Android Syncthing-Fork 二次开发）\",\"private\":false,\"has_issues\":true,\"has_wiki\":false,\"auto_init\":false}" \
    > "$TMP_REPO"
elif [ "$HTTP" != "200" ]; then
  echo "[publish] Unexpected HTTP $HTTP:" >&2
  cat "$TMP_REPO" >&2
  exit 1
fi

CLONE_URL=$(node -e "console.log(require(process.argv[1]).clone_url)" "$TMP_REPO")
[ -n "$CLONE_URL" ] || { echo "[publish] Failed to read clone_url" >&2; exit 1; }
echo "[publish] Remote: https://github.com/${USER}/${REPO}.git"
cd "$ROOT"
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/${USER}/${REPO}.git"
BASIC_AUTH=$(printf "%s:%s" "$USER" "$TOKEN" | base64 -w0)
git -c "http.https://github.com/.extraheader=Authorization: Basic ${BASIC_AUTH}" push -u origin main

echo "[publish] Creating release ${TAG}..."
curl -fsS --max-time 30 "${AUTH[@]}" -X POST -H "Accept: application/vnd.github+json" \
  -H "Content-Type: application/json" "$API/repos/${USER}/${REPO}/releases" \
  -d "{\"tag_name\":\"${TAG}\",\"name\":\"SynChat ${TAG}\",\"body\":\"聊天式跨网文件互传。详见 README.md 与 docs/。\\n\\n- Windows：解压免安装版后双击 SynChat.exe\\n- Android：安装 SynChat-Android.apk（debug 签名，可与官方版共存）\",\"draft\":false,\"prerelease\":false}" \
  > "$TMP_RELEASE"
UPLOAD_URL=$(node -e "console.log(require(process.argv[1]).upload_url.replace('{?name,label}',''))" "$TMP_RELEASE")

for f in "$@"; do
  if [ -f "$f" ]; then
    ASSET="$(basename "$f")"
    ASSET_ENC="$(python -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$ASSET")"
    echo "[publish] Uploading ${ASSET}..."
    curl -fsS --max-time 600 "${AUTH[@]}" -X POST -H "Accept: application/vnd.github+json" \
      -H "Content-Type: application/octet-stream" \
      --data-binary @"$f" "${UPLOAD_URL}?name=${ASSET_ENC}" > /dev/null
  else
    echo "[publish] Skip missing asset: $f"
  fi
done

echo "[publish] Done: https://github.com/${USER}/${REPO}/releases/tag/${TAG}"
