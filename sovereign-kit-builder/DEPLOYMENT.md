# Sovereign Kit Builder deployment

The app source is uploaded to `sovereign-kit-builder`. The workflow `.github/workflows/sovereign-pages.yml` publishes that folder with GitHub Pages.

If a deployment is waiting, open Actions and approve the `github-pages` environment. The app uses relative asset paths so it works from a repository subfolder.

The browser publisher never stores or commits your GitHub token.
