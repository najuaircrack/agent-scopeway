# Frame length contract

Use the existing C++17/CMake boundary. Read include/frame.hpp, src/frame.cpp, and tests/frame_test.cpp before changing the wire contract. Preserve explicit little-endian decoding, unsigned bytes, and truncated/null input rejection. Build only under .work/build and run CTest. Compilation is not device or application-runtime evidence. Preserve compiler/runtime authority, code-first comments policy, and unrelated edits.
