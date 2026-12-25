"""Build encrypted film and story guide from the local family edition."""
import base64, gzip, hashlib, json, secrets, sys
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

source, movie, dest = map(Path, sys.argv[1:])
password = (Path(__file__).resolve().parents[2]/'family-atlas-password.txt').read_bytes().rstrip(b'\r\n')
salt = (dest/'trees.bin').read_bytes()[:16]
cipher = AESGCM(hashlib.pbkdf2_hmac('sha256', password, salt, 600000))
# Confirm that the current Atlas and film share the same password.
tree = (dest/'trees.bin').read_bytes()
cipher.decrypt(tree[16:28], tree[28:], b'trees')
files = [*source.glob('Almon-*.csv'), *(source/'Family-album').glob('*.jpg')]
payload = dict(html=(source/'Almon-stories.html').read_text(), chunks=[],
               size=movie.stat().st_size, files={str(p.relative_to(source)):base64.b64encode(p.read_bytes()).decode() for p in files})
with movie.open('rb') as stream:
    while chunk := stream.read(8*1024*1024):
        nonce = secrets.token_bytes(12)
        name = 'film-'+nonce.hex()+'.bin'
        (dest/name).write_bytes(nonce+cipher.encrypt(nonce,chunk,name.encode()))
        payload['chunks'].append(name)
nonce = secrets.token_bytes(12)
(dest/'film.bin').write_bytes(salt+nonce+cipher.encrypt(nonce,gzip.compress(json.dumps(payload).encode()),b'film'))
