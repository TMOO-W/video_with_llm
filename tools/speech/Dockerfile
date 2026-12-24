# Speech recognition in a closed box: only the command-line program of whisper.cpp, built from its official source.
# The source is fetched by commit, so its content cannot change under this file. The server and other examples are left out.
# Built by: node tools/listen.mjs --setup    About it: docs/optional.md
FROM debian@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git cmake make g++
RUN git init -q /src && cd /src && git remote add origin https://github.com/ggml-org/whisper.cpp.git \
 && git fetch -q --depth 1 origin 96ec4d9823e9d0211944172da35f9f29134af990 && git checkout -q FETCH_HEAD \
 && test "$(git rev-parse HEAD)" = 96ec4d9823e9d0211944172da35f9f29134af990
RUN cmake -S /src -B /b -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF \
      -DGGML_OPENMP=OFF -DCMAKE_EXE_LINKER_FLAGS="-static-libstdc++ -static-libgcc" \
 && cmake --build /b --target whisper-cli -j 8

FROM debian@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c
COPY --from=build /b/bin/whisper-cli /usr/local/bin/whisper-cli
USER 65534:65534
ENTRYPOINT ["whisper-cli"]
