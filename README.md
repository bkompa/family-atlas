# Family Atlas

Browser viewer under AGPL-3.0. The build uses [Genealib](https://github.com/davidbonet/genealib) at 7a0dc9b363937b9015f8c7cdc4cfab989c6d639141f7aea22424a98e78c8a045 and Python cryptography. Install both into a virtual environment. Run from the archive root.

```
python atlas/build.py ../family-atlas
cp atlas/{index.html,app.js,style.css,LICENSE,build.py,README.md} ../family-atlas/
python atlas/test_viewer.py ../family-atlas
```

Testing requires Playwright and Chrome. Publish only these six source files, an empty .nojekyll and the encrypted files directory and trees.bin to the separate Pages repository. Never publish the archive root. Rebuild manually after tree edits. The data is a snapshot of people, families, facts, notes and relationship assessments. All tracked Kompa and Almon files are included. Source repository visibility is independent of viewer encryption.

The builder creates or reuses family-atlas-key.txt beside the source repository. Back it up securely. Anyone with the key can read both trees. Old encrypted releases may remain in Git history. Changing keys cannot revoke earlier copies. Only enter the key on a trusted deployment. The browser uses Web Crypto AES-256-GCM and stores only keyed profile identifiers in localStorage. Favorites survive rebuilds with the same key and profile IDs.
