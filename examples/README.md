# Working example repositories

These small original fixtures show independent project structures that can adopt the workflow. They need no copied product source or credentials. Each has its own instructions and real checks; no dependency installation is needed for the JavaScript or Python examples.

| Example | Shape | Check from that directory |
| --- | --- | --- |
| [JavaScript tool](javascript-tool/README.md) | One Node runtime and a small CLI | `node --test test/*.test.mjs` |
| [Python tool](python-tool/README.md) | Standard-library module and CLI | `python -B -m unittest discover -s tests` |
| [Mixed runtime](mixed-runtime/README.md) | Real `packages/*` source plus independent Python API | `npm test` and `python -B -m unittest discover -s api/tests` |
| [Native](native/README.md) | C++17 contract and CMake/CTest | Configure/build under `.work/build`, then run CTest. |
| [Documentation](documentation/README.md) | Local Markdown and a bounded link checker | `node tools/check-links.mjs` |

Run one heavyweight check at a time. Toolchain availability and actual execution are separate from the fact that an example contains valid commands. Use the repository setup dry run before adopting toolkit files into any example; installation artifacts are not pre-generated here.
