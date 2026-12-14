#!/bin/bash
# Build the two independent FFmpeg programs for the macOS download.
set -euo pipefail
[ "$(uname -sm)" = "Darwin arm64" ] || { echo 'Requires an Apple Silicon Mac.' >&2; exit 1; }
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:-$here/../release/media}"
mkdir -p "$out"
out=$(cd "$out" && pwd)
tmp=$(mktemp -d /tmp/studio-media.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
export MACOSX_DEPLOYMENT_TARGET=13.0
export PATH="$tmp/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export PKG_CONFIG_PATH="$tmp/lib/pkgconfig"
jobs=${JOBS:-6}
cd "$tmp"
pkg=pkgconf-2.3.0.tar.xz
x264=x264-31e19f92.tar.gz
ff=ffmpeg-8.1.4.tar.xz
fetch(){
  if [ -e "$here/$1" ]; then cp "$here/$1" "$1"; else curl -fsSL --retry 3 "$2" -o "$1"; fi
  echo "$3  $1" | shasum -a 256 -c -
}
fetch "$pkg" https://distfiles.ariadne.space/pkgconf/pkgconf-2.3.0.tar.xz 3a9080ac51d03615e7c1910a0a2a8df08424892b5f13b0628a204d3fcce0ea8b
fetch "$x264" https://codeload.github.com/mirror/x264/tar.gz/31e19f92f00c7003fa115047ce50978bc98c3a0d d053c9d86988d6bc78237ca5205865c5ddf99c98ef4cd9927eec8f6d388f6dd9
tar xf "$pkg"; tar xf "$x264"
(cd pkgconf-*/ && ./configure --prefix="$tmp" --disable-shared --enable-static --disable-dependency-tracking && make -j"$jobs" && make install)
ln -sf pkgconf bin/pkg-config
(cd x264-*/ && ./configure --prefix="$tmp" --enable-static --disable-cli --disable-opencl --bit-depth=8 && make -j"$jobs" && make install)
fetch "$ff" https://ffmpeg.org/releases/ffmpeg-8.1.4.tar.xz 8155bdaf6640bfcec206d543a152832d1737a225eb64edf7d9e4f912f0f04bac
tar xf "$ff"
cd ffmpeg-8.1.4
./configure --prefix="$tmp" --enable-gpl --enable-libx264 --disable-debug --disable-shared --enable-static \
  --disable-doc --disable-network --disable-ffplay --disable-autodetect --enable-zlib --disable-avdevice \
  --disable-everything --enable-encoder=libx264,aac,mjpeg,pcm_s16le,png,wrapped_avframe \
  --enable-decoder=h264,hevc,mpeg1video,mpeg2video,mpeg4,h263,mjpeg,prores,dvvideo,av1,vp8,vp9,rawvideo,png,apng,pcm_*,aac,aac_latm,alac,mp3,mp3float,mp2,ac3,eac3,flac,opus,vorbis \
  --enable-filter=scale,overlay,aresample,format,trim,atrim,asetpts,setpts,atempo,tpad,adelay,asetnsamples,afade,fps,pad,transpose,hflip,vflip,rotate,setsar,anull,null,volume,split,asplit,copy,aformat \
  --enable-protocol=file,pipe,fd --enable-demuxer=mov,concat,image2,png_pipe,matroska,avi,wav,mp3,aac,mpegts,hevc,h264 \
  --enable-muxer=mp4,mov,image2,null --enable-parser=aac,aac_latm,ac3,flac,h264,hevc,mjpeg,mpeg4video,mpegaudio,mpegvideo,opus,png,vorbis,vp9,av1 --enable-bsf=aac_adtstoasc,extract_extradata,h264_mp4toannexb,hevc_mp4toannexb,vp9_superframe,remove_extra --enable-pthreads --extra-cflags="-I$tmp/include" --extra-ldflags="-L$tmp/lib" --cc=clang --pkg-config="$tmp/bin/pkgconf"
make -j"$jobs" ffmpeg ffprobe
cp ffmpeg ffprobe "$out/"
cp COPYING.GPLv2 "$out/FFmpeg-COPYING.txt"
cp ../x264-*/COPYING "$out/x264-COPYING.txt"
otool -L "$out/ffmpeg" "$out/ffprobe"
"$out/ffmpeg" -version
