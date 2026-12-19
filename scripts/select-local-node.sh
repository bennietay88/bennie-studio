# Source from the local launchers after changing into the extracted folder.
# Finder's PATH often omits nvm and versioned Homebrew Node installs.
select_local_node() {
  for candidate in "$PWD/runtime/node" "$(command -v node 2>/dev/null || true)" /opt/homebrew/opt/node@26/bin/node /usr/local/opt/node@26/bin/node "$HOME"/.nvm/versions/node/v26.*/bin/node "${NVM_DIR:-$HOME/.nvm}"/versions/node/v26.*/bin/node "$HOME"/.local/share/fnm/node-versions/v26.*/installation/bin/node "$HOME"/.volta/tools/image/node/26.*/bin/node; do
    [ -n "$candidate" ] && [ -x "$candidate" ] || continue
    if "$candidate" -e 'process.exit(process.versions.node.split(".")[0]==="26"?0:1)' >/dev/null 2>&1; then
      NODE="$candidate"
      export PATH="$(dirname "$NODE"):$PATH"
      return 0
    fi
  done
  NODE="$(command -v node 2>/dev/null || true)"
  echo "Node.js 26.x not found. Detected: $("${NODE:-false}" --version 2>/dev/null || echo 'none'). Install Node.js 26 from https://nodejs.org/ and reopen."
  return 1
}
