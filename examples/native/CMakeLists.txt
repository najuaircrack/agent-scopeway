cmake_minimum_required(VERSION 3.20)
project(scopeway_frame_example LANGUAGES CXX)

add_library(frame src/frame.cpp)
target_include_directories(frame PUBLIC include)
target_compile_features(frame PUBLIC cxx_std_17)

enable_testing()
add_executable(frame_test tests/frame_test.cpp)
target_link_libraries(frame_test PRIVATE frame)
add_test(NAME frame_contract COMMAND frame_test)
