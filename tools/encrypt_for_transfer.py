# Encrypts files (AES-256-GCM) so they can pass through the public repo's `aktarim` branch.
# Usage: python3 encrypt_for_transfer.py OUT_DIR FILE... ; prints the hex key. Output: OUT_DIR/<n>.bin = iv(12) + ciphertext.
import os, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
out, files = sys.argv[1], sys.argv[2:]
key = AESGCM.generate_key(bit_length=256)
os.makedirs(out, exist_ok=True)
for i, f in enumerate(files, 1):
    iv = os.urandom(12)
    open(os.path.join(out, f"{i}.bin"), "wb").write(iv + AESGCM(key).encrypt(iv, open(f, "rb").read(), None))
print(key.hex())
