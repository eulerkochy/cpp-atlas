# Build your own std::execution - test harness.
#
#   cmake --preset debug && cmake --build --preset debug && ctest --preset debug
#   ctest --preset debug -L stage-02            # one stage
#
# Options:
# maintainer:begin
#   CPPATLAS_SOLUTION=ON  test solution/include/my/*.hpp (reference solution)
#   CPPATLAS_SOLUTION_DIR=<dir>  with CPPATLAS_SOLUTION=ON: use <dir>/my/*.hpp instead
#                         (ci.sh points it at a mutated copy of the solution)
# maintainer:end
#   CPPATLAS_SANITIZE=ON  AddressSanitizer + UndefinedBehaviorSanitizer (asan-ubsan preset)
#   CPPATLAS_TSAN=ON      ThreadSanitizer (tsan preset; data races in run_loop, when_all, the pool)
# Compiler: the usual CMAKE_CXX_COMPILER / CXX environment variable.
#
# Targets: stage_01 .. stage_09 (one executable per tests/stage_NN.cpp that
# exists), ctest names stage-01 .. stage-09 with label stage-NN.
cmake_minimum_required(VERSION 3.23)

# CMake >= 4.0 no longer picks a macOS SDK by default; Homebrew GCC then cannot
# find <stdio.h>. Pick the active SDK before project() unless the user chose one.
if(CMAKE_HOST_APPLE AND NOT DEFINED CMAKE_OSX_SYSROOT AND NOT DEFINED ENV{SDKROOT})
  execute_process(COMMAND xcrun --show-sdk-path
                  OUTPUT_VARIABLE _cppatlas_sdk OUTPUT_STRIP_TRAILING_WHITESPACE ERROR_QUIET)
  if(_cppatlas_sdk)
    set(CMAKE_OSX_SYSROOT "${_cppatlas_sdk}" CACHE PATH "macOS SDK")
  endif()
endif()

project(cppatlas_execution LANGUAGES CXX)
enable_testing()

# maintainer:begin
option(CPPATLAS_SOLUTION "Build against solution/include (private reference solution)" OFF)
set(CPPATLAS_SOLUTION_DIR "${CMAKE_CURRENT_SOURCE_DIR}/solution/include" CACHE PATH
    "Include directory that holds the reference solution's my/execution.hpp")
# maintainer:end
option(CPPATLAS_SANITIZE "Enable AddressSanitizer + UndefinedBehaviorSanitizer" OFF)
option(CPPATLAS_TSAN "Enable ThreadSanitizer" OFF)
if(CPPATLAS_SANITIZE AND CPPATLAS_TSAN)
  message(FATAL_ERROR "CPPATLAS_SANITIZE and CPPATLAS_TSAN cannot be combined (ASan and TSan are exclusive).")
endif()

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Debug CACHE STRING "Build type" FORCE)
endif()

# ccache, automatically, unless a launcher was chosen explicitly.
if(NOT CMAKE_CXX_COMPILER_LAUNCHER)
  find_program(CPPATLAS_CCACHE ccache)
  if(CPPATLAS_CCACHE)
    set(CMAKE_CXX_COMPILER_LAUNCHER "${CPPATLAS_CCACHE}")
  endif()
endif()

include(cmake/Sanitizers.cmake)
set(THREADS_PREFER_PTHREAD_FLAG ON)
find_package(Threads REQUIRED)

# --- the subject: which my/*.hpp the tests see -------------------------------
add_library(cppatlas_subject INTERFACE)
target_include_directories(cppatlas_subject INTERFACE "${CMAKE_CURRENT_SOURCE_DIR}/include")
# maintainer:begin
if(CPPATLAS_SOLUTION)
  if(NOT EXISTS "${CPPATLAS_SOLUTION_DIR}/my/execution.hpp")
    message(FATAL_ERROR
      "CPPATLAS_SOLUTION=ON but ${CPPATLAS_SOLUTION_DIR}/my/execution.hpp "
      "does not exist (the reference solution is not shipped in the learner template).")
  endif()
  # The solution directory first, so <my/execution.hpp> resolves to it.
  target_include_directories(cppatlas_subject BEFORE INTERFACE "${CPPATLAS_SOLUTION_DIR}")
endif()
# maintainer:end

# --- warnings + sanitizers, shared by every TU -------------------------------
add_library(cppatlas_flags INTERFACE)
if(MSVC)
  target_compile_options(cppatlas_flags INTERFACE /W4 /permissive- /Zc:__cplusplus /EHsc /utf-8)
else()
  target_compile_options(cppatlas_flags INTERFACE -Wall -Wextra)
endif()
cppatlas_apply_sanitizers(cppatlas_flags)
target_link_libraries(cppatlas_flags INTERFACE Threads::Threads)

# The coroutine task in stage 9's tests (tests/support/sender_task.hpp) uses
# symmetric transfer: `await_suspend(...) -> coroutine_handle<>` must become a
# TAIL CALL so long chains run in constant stack space. Clang always emits it
# as a guaranteed tail call. GCC 16 only does so when sibling-call
# optimization is on, which -O0 turns off, and AddressSanitizer's
# use-after-scope instrumentation blocks it as well (measured with GCC 16.2).
if(CMAKE_CXX_COMPILER_ID STREQUAL "GNU")
  target_compile_options(cppatlas_flags INTERFACE -foptimize-sibling-calls)
  if(CPPATLAS_SANITIZE)
    target_compile_options(cppatlas_flags INTERFACE -fno-sanitize-address-use-after-scope)
  endif()
endif()

# --- doctest main, compiled once ---------------------------------------------
add_library(cppatlas_doctest_main STATIC tests/support/doctest_main.cpp)
target_include_directories(cppatlas_doctest_main PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}/tests/support")
target_link_libraries(cppatlas_doctest_main PUBLIC cppatlas_flags)

# --- harness self-test: the fixtures alone, independent of the learner --------
add_executable(harness_selftest tests/support/selftest.cpp)
target_link_libraries(harness_selftest PRIVATE cppatlas_subject cppatlas_doctest_main cppatlas_flags)
add_test(NAME harness-selftest COMMAND harness_selftest)
set_tests_properties(harness-selftest PROPERTIES LABELS "harness" TIMEOUT 60
  ENVIRONMENT "${CPPATLAS_TEST_ENV}")

# --- one executable + one ctest test per stage file that exists ---------------
set(CPPATLAS_STAGES "")
foreach(n RANGE 1 9)
  set(nn "0${n}")
  set(src "${CMAKE_CURRENT_SOURCE_DIR}/tests/stage_${nn}.cpp")
  if(NOT EXISTS "${src}")
    continue()
  endif()
  add_executable(stage_${nn} "${src}")
  target_link_libraries(stage_${nn} PRIVATE cppatlas_subject cppatlas_doctest_main cppatlas_flags)
  add_test(NAME stage-${nn} COMMAND stage_${nn})
  set_tests_properties(stage-${nn} PROPERTIES
    LABELS "stage-${nn}"
    TIMEOUT 60
    ENVIRONMENT "${CPPATLAS_TEST_ENV}")
  list(APPEND CPPATLAS_STAGES "${nn}")
endforeach()

# Tells ./cppatlas which stages exist and how to run them (one value per line).
file(WRITE "${CMAKE_BINARY_DIR}/cppatlas-stages.txt" "")
foreach(nn IN LISTS CPPATLAS_STAGES)
  file(APPEND "${CMAKE_BINARY_DIR}/cppatlas-stages.txt" "${nn}\n")
endforeach()
string(REPLACE ";" "\n" _env_lines "${CPPATLAS_TEST_ENV}")
file(WRITE "${CMAKE_BINARY_DIR}/cppatlas-test-env.txt" "${_env_lines}\n")

message(STATUS "cppatlas: stages found: ${CPPATLAS_STAGES}")
set(_subject "include/my/execution.hpp")
# maintainer:begin
if(CPPATLAS_SOLUTION)
  set(_subject "${CPPATLAS_SOLUTION_DIR}/my/execution.hpp (CPPATLAS_SOLUTION=ON)")
endif()
# maintainer:end
message(STATUS "cppatlas: subject = ${_subject}; asan-ubsan = ${CPPATLAS_SANITIZE}; tsan = ${CPPATLAS_TSAN}")
