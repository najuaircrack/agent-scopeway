# Inventory example

A Python 3.11 standard-library module applies an integer stock change and rejects a negative result. It has no installed dependencies and no relationship to an application JavaScript lockfile.

From this directory run:

```sh
python -B -m unittest discover -s tests
python -B src/inventory.py 3 -3
python -B src/inventory.py 2 -3
```

The valid command prints `0`; the last command intentionally fails with an explanation. `-B` avoids disposable bytecode files. After toolkit setup, use `node tools/scopeway.mjs route --file src/inventory.py` to find the owning instructions and checks.
