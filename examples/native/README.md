# Native contract example

A C++17 library reads an unsigned little-endian frame length and rejects missing or truncated input. The test checks measured zero, high bytes, and both rejection paths without relying on assertions disabled by release builds.

With an installed CMake 3.20+ and C++17 compiler, run serially from this directory:

```sh
cmake -S . -B .work/build
cmake --build .work/build --config Release
ctest --test-dir .work/build -C Release --output-on-failure
```

These commands write build artifacts under this example's `.work/`. Do not install a compiler or change machine-wide environment settings merely to make a support claim. Record the toolchain and actual results when exercised. No device, ABI compatibility with another program, or production runtime behavior is established by this standalone example.
