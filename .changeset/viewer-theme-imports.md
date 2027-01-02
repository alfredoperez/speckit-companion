---
"speckit-viewer": patch
---

The theme files import each other as `./roles.css`. A bundler such as Turbopack read the bare `roles.css` as a package and failed the whole build.
