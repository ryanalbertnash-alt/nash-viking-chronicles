# Audio credits

## Music

Every live music bed is an original arrangement made for this game. The notes, rhythms, and mixes were written here in `scripts/make-real-music.py`. The sounds themselves are real recorded performances, not oscillators, chiptune, or a General MIDI soundfont:

- French horn, tenor trombone, tuba, cello, violin, bass drum, snare, and timpani come from Versilian Studios’ VSCO 2 Community Edition, recorded by Sam Gossner and Simon Dalzell. License: CC0 1.0. https://github.com/sgossner/VSCO-2-CE and https://versilian-studios.com/vsco-community/
- The choir is real human Gregorian chant sung by Membeth and released into the public domain on Wikimedia Commons: `Johannes.Hymnus.ogg`, `Veni.creator.spiritus.ogg`, `Ostersequenz.ogg`, `Puer.natus.est.ogg`, `Rorate.ogg`, `Dies.irae.ogg`, and `Ecce.lignum.Crucis.ogg`.

No audio was taken from Ryan’s reference videos. Those videos were style guides only:

- Nash Viking clan: the two Stormborn Chants videos, for epic Viking war chants, drums, horns, and choir.
- Grogs: the Lord of the Rings epic battle music mix, for dark heavy war music.
- Grog battle: “Orcs march on Minas Tirith,” for a heavy army marching to war.

Nash Viking clan, live beds:

- `village.mp3` — slow real drums, cello, horn, and human chant for the hall.
- `march.mp3` — marching bass drum and snare, horn line, cello, and chant.
- `battle.mp3` — faster war drums, horn calls, strings, and chant.
- `victory-sting.mp3` and `defeat-sting.mp3` — rising or falling horns, cello, and chant.

Grog beds, lower and heavier, with tuba, trombone, pounding drums, and darker chant:

- `village-grog.mp3`, `march-grog.mp3`
- `battle-grog.mp3` — a heavy Grog army march: bass drum, snare, timpani, tuba, trombone, horn, and low chant.
- `victory-sting-grog.mp3` and `defeat-sting-grog.mp3`

The volume slider and the mute cover the score, the effects, and the voices together. Any spoken line ducks the music.

Earlier original beds are still in this folder (`explore-viking.mp3`, `explore-grog.mp3`, `battle-viking.mp3`, `victory.mp3`, `defeat.mp3`). The live game does not play them. They are not from Warhammer or any other game. The old `battle-grog.mp3` was replaced by the new Grog battle bed of the same name.

## Places

Towns and villages outside the saga's own list come from the GeoNames gazetteer for Canada and the United States (feature class P). GeoNames is used under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Credit: GeoNames, https://www.geonames.org/

Map tiles are OpenFreeMap (OpenStreetMap data, ODbL). Roads are routed live with Valhalla, and with OSRM if Valhalla does not answer. © OpenStreetMap contributors.

## Voices

Character lines and the driving narrator are generated with [eSpeak NG](https://github.com/espeak-ng/espeak-ng) 1.51, which is GPL-3.0. The files in `voices/` are output of that program, then, for the Grogs, pitched down and roughened with ffmpeg. The narrator speaks fresh battle reports through the same engine on the server (`en-gb-x-rp`). eSpeak NG itself is not copied into the web app; a host that wants the narrator installs the `espeak-ng` package. The Docker image does this.

Each of the 24 champions has five lines: recruit, battle cry, victory, defeat, and low health.

## Battle figures

The battle is a painted tabletop. Each standee is cut from Ryan Nash's champion paintings (the name plaque removed). Generic troops reuse those cut-outs, smaller and a little darker. The board, fire, and the hall or camp are painted in the same scene.

## Sound effects

These recordings are from Kenney's CC0 packs (public domain, no credit required; credit is given anyway):

- Impact Sounds: `clash.mp3` (metal), `shield.mp3` (plate), `shield-wood.mp3`, `bell.mp3`
- RPG Audio: `axe.mp3` (chop), `sword.mp3` (knife), `coins.mp3`

https://kenney.nl/assets/impact-sounds  
https://kenney.nl/assets/rpg-audio  
Kenney (www.kenney.nl), CC0 1.0

These were made for this game, also free to bundle:

- `horn.mp3`, `drums.mp3`, `drink.mp3`, `oars.mp3`
- `arrow.mp3` — a short synthesized whoosh for shafts in the 3D battle
- `roar.mp3` — an eSpeak shout, then the same grit used on the Grogs

While the car is moving, music sits lower and drops further under any voice. The volume slider and mute cover music, effects, and voices together.
