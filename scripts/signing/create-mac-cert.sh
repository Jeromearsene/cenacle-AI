#!/bin/sh
# Creates the self-signed certificate that signs the macOS releases (scripts/signing/sign-mac.mjs).
# Run it once: a new certificate is a new signer for everyone who has the app installed.
#
#   sh scripts/signing/create-mac-cert.sh ~/cenacle-signing
set -eu

out="${1:-}"
if [ -z "$out" ]; then
  echo "Usage: $0 <new-folder>" >&2
  exit 1
fi
if [ -e "$out" ]; then
  echo "$out already exists: not overwriting a certificate." >&2
  exit 1
fi
# The system's openssl: `security import` cannot read the .p12 of a recent OpenSSL by default.
openssl="${OPENSSL:-/usr/bin/openssl}"

umask 077
mkdir -p "$out"
cat >"$out/openssl.cnf" <<CONFIG
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = Cenacle Release Signing
[ext]
basicConstraints = critical,CA:false
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
CONFIG

"$openssl" rand -hex 24 | tr -d '\n' >"$out/password.txt"
"$openssl" req -x509 -newkey rsa:2048 -nodes -days 7300 -config "$out/openssl.cnf" \
  -keyout "$out/key.pem" -out "$out/cert.pem" 2>/dev/null
"$openssl" pkcs12 -export -inkey "$out/key.pem" -in "$out/cert.pem" \
  -out "$out/cenacle-signing.p12" -passout "file:$out/password.txt"
rm "$out/key.pem" "$out/openssl.cnf"

cat <<NEXT
Certificate created in $out

1. Give it to the Release workflow:
     base64 < "$out/cenacle-signing.p12" | gh secret set MAC_SIGN_P12 --repo Jeromearsene/cenacle-AI
     gh secret set MAC_SIGN_P12_PASSWORD --repo Jeromearsene/cenacle-AI < "$out/password.txt"
2. Keep cenacle-signing.p12 and password.txt somewhere safe (a password manager): GitHub
   never shows a secret again.
3. Delete the folder.
NEXT
