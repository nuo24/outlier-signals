#!/bin/zsh
# Run only from a trusted local checkout. The key is never written to disk.
set -eu
cd "$0:h"
umask 077
node_bin="$(command -v node || true)"
if [[ -z $node_bin ]]; then
  for binary in /opt/homebrew/bin/node /usr/local/bin/node "$HOME"/.nvm/versions/node/*/bin/node(NOn); do
    if [[ -x $binary ]]; then node_bin=$binary;break;fi
  done
fi
if [[ -z $node_bin ]]; then print 'Install Node 20+ to run private verification.';exit 1;fi
print 'OUTLIER People · Hunter Free only · maximum three lookup requests'
print 'The domain and candidate names or work addresses go to Hunter.'
read -r 'company_domain?Company domain (default tryprofound.com) > '
if [[ -z ${HUNTER_API_KEY:-} && -x /usr/bin/security ]]; then
  HUNTER_API_KEY="$(/usr/bin/security find-generic-password -a "$USER" -s outlier-hunter -w 2>/dev/null)" || HUNTER_API_KEY=""
fi
if [[ -z ${HUNTER_API_KEY:-} ]]; then
  read -rs 'HUNTER_API_KEY?Hunter Free API key (hidden) > '
  print
fi
export HUNTER_API_KEY
trap 'unset HUNTER_API_KEY' EXIT
mkdir -p private
output=$(mktemp -d private/people.XXXXXXXX)
if "$node_bin" enrich.js --domain "${company_domain:-tryprofound.com}" --format verified --hunter-free > "$output/verified.csv"; then
  print "Private verified-only file saved in $PWD/$output/verified.csv"
  print 'A header alone means no address passed the checks.'
else
  print 'Verification failed. Disregard the empty output file.'
  exit 1
fi
