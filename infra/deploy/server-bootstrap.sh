#!/usr/bin/env bash
# Debian 12. Run as root from a reviewed checkout with the dedicated public key.
set -euo pipefail
umask 022
[[ $EUID -eq 0 ]]
key=${1:?provide the Smart Cooking deployment public key file}
read -r algorithm public_key _ < "$key"
[[ $algorithm == ssh-ed25519 && $public_key =~ ^[A-Za-z0-9+/=]+$ ]]
ssh-keygen -lf "$key" >/dev/null
src=$(dirname "$(realpath "$0")")
base=/opt/smart-cooking
tools=/usr/local/libexec/smart-cooking
node_version=$(<"$src/../../.node-version")
[[ $node_version =~ ^24\.[0-9]+\.[0-9]+$ ]]
node_root="$base/node-v$node_version"
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
install -d -m 0755 "$base" "$base/releases" "$tools" /etc/nginx/snippets/apps
if [[ ! -x "$node_root/bin/node" ]]; then
  case $(uname -m) in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) exit 1 ;; esac
  archive="node-v$node_version-linux-$arch.tar.xz"
  (cd "$stage" && curl -fsSLO "https://nodejs.org/dist/v$node_version/$archive" &&
   curl -fsS "https://nodejs.org/dist/v$node_version/SHASUMS256.txt" | grep -F "  $archive" | sha256sum -c -)
  install -d -m 0755 "$node_root"
  tar -xJf "$stage/$archive" --strip-components=1 --no-same-owner -C "$node_root"
fi
export PATH="$node_root/bin:$PATH"
[[ $(node -p 'process.versions.node') == "$node_version" ]]
pnpm_version=$(node -p 'require(process.argv[1]).packageManager.split("@")[1]' "$src/../../package.json")
if [[ ! -x "$node_root/bin/pm2-runtime" || ! -x "$node_root/bin/pnpm" || $(pnpm --version) != "$pnpm_version" ]]; then
  npm install -g --prefix "$node_root" --ignore-scripts --no-audit --no-fund "pnpm@$pnpm_version" pm2@7.1.2
fi
ln -sfnT "$node_root" "$base/runtime"

if ! id smart-cooking >/dev/null 2>&1; then
  useradd --system --create-home --home-dir /var/lib/smart-cooking --shell /usr/sbin/nologin smart-cooking
fi
deploy_user=${DEPLOY_SSH_USER:?set the dedicated SSH deployment account}
[[ $deploy_user =~ ^[a-z_][a-z0-9_-]{0,30}$ && $deploy_user != root && $deploy_user != smart-cooking ]]
deploy_home="/var/lib/$deploy_user"
if ! id "$deploy_user" >/dev/null 2>&1; then
  useradd --system --no-create-home --home-dir "$deploy_home" --shell /bin/sh "$deploy_user"
fi
[[ $(getent passwd "$deploy_user" | cut -d: -f6) == "$deploy_home" ]]
install -d -m 0755 -o root -g root "$deploy_home" "$deploy_home/.ssh"
install -d -m 0750 -o root -g smart-cooking /etc/smart-cooking
envfile=/etc/smart-cooking/production.env
if [[ ! -e "$envfile" && -f "$base/api/.env" && ! -L "$base/api/.env" ]]; then
  # Open the existing credential as the service user to avoid following a privileged path.
  runuser -u smart-cooking -- cat "$base/api/.env" > "$stage/production.env"
  install -m 0640 -o root -g smart-cooking "$stage/production.env" "$envfile"
fi
install -d -m 0755 "$base/api" /var/www/html/smart-cooking
install -d -m 0750 -o smart-cooking -g smart-cooking /var/log/smart-cooking
install -m 0755 "$src/receive.py" "$src/remote-apply.sh" "$src/apply-nginx.sh" "$tools/"
install -m 0644 "$src/check-api.mjs" "$tools/"
unit=/etc/systemd/system/smart-cooking-api.service
if [[ -f "$unit" && ! -e "$base/before-ci.service" ]] && ! cmp -s "$unit" "$src/smart-cooking-api.service"; then
  cp -p "$unit" "$base/before-ci.service"
fi
install -m 0644 "$src/smart-cooking-api.service" "$unit"
systemctl daemon-reload
systemctl enable smart-cooking-api.service
printf '%s ALL=(root) NOPASSWD: %s/receive.py ""\n' "$deploy_user" "$tools" > "$stage/sudoers"
visudo -cf "$stage/sudoers"
install -m 0440 "$stage/sudoers" /etc/sudoers.d/"$deploy_user"
printf 'restrict,command="/usr/bin/timeout 12m /usr/bin/sudo -n %s/receive.py" %s %s\n' "$tools" "$algorithm" "$public_key" > "$stage/authorized_keys"
install -m 0644 "$stage/authorized_keys" "$deploy_home/.ssh/authorized_keys"
echo "Deployment receiver installed. Configure $envfile before the first release."
