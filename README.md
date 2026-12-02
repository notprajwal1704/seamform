# Seamform

Seamform is a local workbench for importing modules, building planar quad meshes, unrolling fabrication panels, and previewing how a top load transfers across seams.

The workflow is **Tiles → PQ Mesh → Seam Loads → I/O**. Import modules in Tiles, then build and unwrap panels in PQ Mesh.

## Get a copy

On GitHub, use **Code → Download ZIP**, then extract the ZIP. For a copy you can update with Git, sign in to GitHub and run:

```sh
git clone https://github.com/notprajwal1704/seamform.git
cd seamform
```

## Run locally

Install [Node.js](https://nodejs.org/) 18 or later. On Windows, open `Launch_Seamform.bat` from the extracted folder or clone. Keep the launcher window open. It opens the browser after the server is ready. If the browser does not open automatically, use the local URL printed in the launcher.

On macOS or Linux, run:

```sh
node app/serve_lab.mjs 8000 --open
```

The app runs through a local web server. Use the printed `http://127.0.0.1:…/pj.html` address. The browser needs internet access to load the rendering libraries.

## Share or update the source

For this private repository, invite the recipient in **Settings → Collaborators → Add people**. Once they accept, they can clone the repository or download the ZIP. Personal-repository collaborators also get write access.

To update a Git clone, run `git pull --ff-only`. To share changes, commit them and run `git push`.

Rhino and OBJ files imported on your computer, local procedural chains, and viewport captures are kept outside version control. Share any models the recipient needs separately.
