# Credits and license scope

Album Kit's implementation and original documentation are distributed under the MIT License in [LICENSE](LICENSE). There are no third-party npm runtime dependencies and no bundled fonts, media assets or external scripts. Node.js and the user's browser are required execution environments, not bundled distributions.

The MIT License applies to the system. It does not grant rights to albums, recordings, images, scripts, trademarks or other content that users load into the system. Users retain responsibility for the rights to their own content.

## Design references

- [unslop](https://github.com/heydamir/unslop), by **Damir Sokolovsky / @heydamir**, was consulted as a design workflow. The upstream skill is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No upstream skill text, scripts or images are redistributed in Album Kit, and no endorsement is implied. This credit records the design reference; it does not relicense upstream material under MIT.
- The Teal preset records four hexadecimal color values with a link to their [Color Hunt reference](https://colorhunt.co/palette/222831393e4600adb5eeeeee). Color Hunt's website, images, logo, code and database are not bundled. The other presets are original combinations.

The initial license review checked imports and distribution files. Adding third-party code, fonts or assets later requires reviewing their licenses separately.

## Optional trailer renderer

Album Kit's own trailer planner, renderer and UI are MIT licensed. Optional packages are installed separately using trailer-requirements.txt. No Python packages, FFmpeg binaries or fonts are redistributed in this repository or sample ZIP.

- [Pillow](https://pillow.readthedocs.io/en/stable/about.html): HPND / MIT-CMU; see its installed license.
- [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg/blob/main/LICENSE): BSD-2-Clause for the wrapper. Platform wheels include a separately licensed FFmpeg executable.
- [python-qrcode](https://github.com/lincolnloop/python-qrcode/blob/main/LICENSE): BSD. Dependencies keep their own licenses.
- [FFmpeg](https://ffmpeg.org/legal.html): LGPL-2.1-or-later, with GPL applying to builds that enable GPL components such as libx264. Do not treat its binaries as MIT or redistribute an installed environment as part of Album Kit without meeting its applicable terms.

Generated videos do not contain these software binaries. Rights to input recordings, artwork, logos and fonts remain separate. Fonts are read from the user's OS or an explicitly configured local font file.
