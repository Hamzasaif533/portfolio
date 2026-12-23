# Ham7a, signpost edition

A fork of the site with a 3D road sign as the home page. The inner pages use the same look, with a small signpost as the menu.

    node build.js --dev      # http://localhost:5520 (restart it after changing build.js)

- `src/home.js` the scene, hover cards, intro and the two pages behind the signs: `#projects` (suitcase) and `#shelf` (books). Their picture rows loop endlessly; `src/home.css` its styles
- `src/art.js` everything drawn: walking man, LED screens, stickers; `src/face.js` the smiley and its behaviour; `src/kit.js` the 3D shapes
- `src/gl.js` the small WebGL renderer, `src/looks.js` the raised smiley and the LED screens, `src/sound.js` the sounds
- `tools/thumbs.py` makes the small pictures in `assets/thumbs/`; run it after adding pictures
- `src/pages.css` and `src/post.js` the inner pages and their signpost menu; `src/find.js` search (Ctrl K)

Content is in `content/site.json`:

- `url`: the public address of the site. Link previews need it (Cloudflare and Netlify fill it in by themselves).
- `place`: `city`, `tz`, `lat`, `lon` for the clock and the live weather (Open-Meteo, no key).
- `projects`: each one gets its own page. `state` (`live` or `in progress`), `live` (link), `private` (hides the repo link), `story`, `platforms`, `gallery`, `video` (mp4 with a .webp of the same name as its still).
- `song`: optional sound file (say `assets/song.mp3`), played softly while the mouse is on the film light.

To try things: `?sky=rain` (`clear`, `cloud`, `storm`, `snow`, `fog`, `wind`) shows a weather, `?sky=late` the sleepy smiley.
`assets/share/` holds the pictures shown when a link is shared.
