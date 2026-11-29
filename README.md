# Seamform

Seamform is a local workbench for importing modules, building planar quad meshes, unrolling fabrication panels, and previewing how a top load transfers across seams.

## Run locally

Install Node.js 18 or later. On Windows, run Launch_TOPOGEN_Lab.bat and keep the launcher window open while using the app. On other platforms, run:

```sh
node TOPOGEN_FDM_Foundry/serve_lab.mjs 8000
```

Then open http://127.0.0.1:8000/index_TOPOGEN_PQM_ELASTICA_FDM.html. The browser loads its rendering libraries from CDNs.

## Sync changes

```sh
git pull --ff-only
git status
git add <files>
git commit -m "Describe the change"
git push
```

Imported models, local procedural chains, and viewport captures are kept outside version control.
