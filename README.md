# Family Atlas

Browser viewer under AGPL-3.0. The build uses [Genealib](https://github.com/davidbonet/genealib) at 7a0dc9b363937b9015f8c7cdc4cfab989c6d639141f7aea22424a98e78c8a045 and Python cryptography. Install both into a virtual environment. Set GENEALIB_ROOT to the pinned Genealib checkout containing index.html. Run from the archive root.

```
python atlas/build.py ../family-atlas
cp atlas/{index.html,auth.js,app.js,style.css,LICENSE,geography.py,chart.py,build.py,README.md} ../family-atlas/
cp -R atlas/vendor ../family-atlas/
python atlas/test_viewer.py ../family-atlas
```

Testing requires Playwright and Chrome. Publish the nine source files, .nojekyll, Kompa.html, Almon.html and the three encrypted .bin files. Keep family-atlas-password.txt beside the repository with mode 0600. Each build uses PBKDF2-SHA256 and AES-256-GCM. Unlocking caches a derived key in sessionStorage until Lock. Older public releases remain in history. Downloads use the public source repository at the build commit. AD37 research copies direct readers to the register notes. Rebuild after committing and pushing archive changes. Keep family-atlas-key.txt outside the repository to preserve existing favorite IDs. Browsers never need the key.

The two generated charts adapt the bundled Genealib viewer with public vital events, evidence notes and profile navigation. The build script contains the modifications. Profile galleries follow GEDCOM media and source references. Reading links index Markdown sections by person or family ID, or a unique full-name mention marked unverified.
Publish vendor/ alongside the viewer for local Markdown rendering and sanitization. Licenses are included.

Install geonamescache==3.0.2 for the offline town index (GeoNames, CC BY 4.0). The chart build uses unique exact modern locality names within a state, province or country. County qualifiers are generally unchecked. Matches are approximate and never written to the GEDCOM. The map includes residence and vital events.

### Historical map locations

The map uses rounded locality coordinates for [Weybread](https://en.wikipedia.org/wiki/Weybread), [Thornbury](https://en.wikipedia.org/wiki/Thornbury,_Gloucestershire), [Attleborough](https://en.wikipedia.org/wiki/Attleborough) and [Guilsborough](https://en.wikipedia.org/wiki/Guilsborough) when the county matches. [Canard, Nova Scotia](https://en.wikipedia.org/wiki/Canard,_Nova_Scotia) represents the dispersed Acadian settlement of Rivière-aux-Canards. Pins do not locate individual homes. Les Mines alone remains too broad to map.
