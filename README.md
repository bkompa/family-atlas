# Family Atlas

Browser viewer under AGPL-3.0. The build uses [Genealib](https://github.com/davidbonet/genealib) at 7a0dc9b363937b9015f8c7cdc4cfab989c6d639141f7aea22424a98e78c8a045 and Python cryptography. Install both into a virtual environment. Run from the archive root.

```
python atlas/build.py ../family-atlas
cp atlas/{index.html,app.js,style.css,LICENSE,build.py,README.md} ../family-atlas/
python atlas/test_viewer.py ../family-atlas
```

Testing requires Playwright and Chrome. Publish the six source files, .nojekyll and trees.json. The snapshot is public. Downloads use the public source repository at the build commit. AD37 research copies direct readers to the register notes. Rebuild after committing and pushing archive changes. Keep family-atlas-key.txt outside the repository to preserve existing favorite IDs. Browsers never need the key.
