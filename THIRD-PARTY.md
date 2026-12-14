# Third-party software

The downloadable Apple Silicon build includes standalone FFmpeg and FFprobe programs (FFmpeg 8.1.4, GPL v2 or later) built with x264 (31e19f92, GPL v2 or later). Surgical Studio invokes these programs as separate command-line tools. Source archives, configuration and the build script for the exact media build are in [Media-Source.tar.gz](https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.0-beta.3/Media-Source.tar.gz). Run `bash build-media-mac.sh ./bin` inside the extracted directory with Xcode Command Line Tools installed. The two license files are in Contents/Resources/media. Set SURGICAL_STUDIO_FFMPEG_DIR to select replacement executables.

- [FFmpeg](https://ffmpeg.org/) and [x264](https://www.videolan.org/developers/x264.html)
- [Electron](https://github.com/electron/electron) and Chromium notices are in Contents/Resources/LICENSE.electron.txt and LICENSES.chromium.html.
- JS packages and [sharp](https://github.com/lovell/sharp) notices are in Contents/Resources/THIRD-PARTY.txt. The [libvips build](https://github.com/lovell/sharp-libvips/tree/v1.3.4) includes libraries under the LGPL and other licenses. See [sources](https://github.com/libvips/libvips/tree/v8.18.7) and [LGPL v3](https://www.gnu.org/licenses/lgpl-3.0.html). The dynamically loaded library is in Contents/Resources/app.asar.unpacked/node_modules/@img. Modification and reverse engineering for debugging modifications to LGPL components are permitted.
- The practice movie contains no clinical data. Its generator is in scripts/make-practice.cjs.

Third-party components remain under their respective licenses. No warranty is provided.
