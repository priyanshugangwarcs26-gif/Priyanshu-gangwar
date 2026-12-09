import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const distAssetsDir = path.join(root, 'dist', 'assets');

fs.mkdirSync(publicDir, { recursive: true });

// 1. Build CSS via Vite
execSync('npx vite build', { stdio: 'inherit', cwd: root });

const cssFile = fs.readdirSync(distAssetsDir).find((f) => f.endsWith('.css'));
if (!cssFile) {
  throw new Error('Could not find compiled CSS asset in dist/assets');
}
const compiledCss = fs.readFileSync(path.join(distAssetsDir, cssFile), 'utf8');

// 2. Bundle React app as a classic IIFE script so it runs cleanly over file:// as well as http://
const tempJsOut = path.join(root, 'dist', 'standalone-bundle.js');
execSync(
  `npx esbuild src/main.tsx --bundle --minify --format=iife --jsx=automatic --loader:.css=empty --define:process.env.NODE_ENV='"production"' --outfile="${tempJsOut}"`,
  { stdio: 'inherit', cwd: root }
);
let bundledJs = fs.readFileSync(tempJsOut, 'utf8');
fs.unlinkSync(tempJsOut);

// 3. Inline all generated JPEG images as base64 data URIs
const imagesDir = path.join(root, 'src', 'assets', 'images');
if (fs.existsSync(imagesDir)) {
  for (const imgName of fs.readdirSync(imagesDir)) {
    if (!imgName.endsWith('.jpg')) continue;
    const imgPath = path.join(imagesDir, imgName);
    const dataUri = `data:image/jpeg;base64,${fs.readFileSync(imgPath).toString('base64')}`;
    const publicImgUrl = `/src/assets/images/${imgName}`;
    bundledJs = bundledJs.split(publicImgUrl).join(dataUri);
  }
}

// Escape </script> sequences inside JS string literals so HTML parser never closes early
const safeJs = bundledJs.replace(/<\/script/gi, '<\\/script');
const safeCss = compiledCss.replace(/<\/style/gi, '<\\/style');

// 4. Read index.html head metadata and construct single-file HTML
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const headMatch = indexHtml.match(/<head>([\s\S]*?)<\/head>/i);
const headInner = headMatch ? headMatch[1] : '<meta charset="UTF-8" /><title>CampusPulse</title>';

const standaloneHtml = `<!doctype html>
<html lang="en">
  <head>${headInner}
    <style>${safeCss}</style>
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
    <div id="root"></div>
    <script>${safeJs}</script>
  </body>
</html>
`;

const htmlOutPath = path.join(publicDir, 'campuspulse.html');
fs.writeFileSync(htmlOutPath, standaloneHtml, 'utf8');

// 5. Package complete full-stack source archive (.zip) using Python zipfile
const zipOutPath = path.join(publicDir, 'campuspulse-source.zip');
const pyScript = `
import os, zipfile

root = ${JSON.stringify(root)}
out_zip = ${JSON.stringify(zipOutPath)}
include_files = ['server.ts', 'index.html', 'package.json', 'tsconfig.json', 'vite.config.ts', 'metadata.json', '.env.example', 'README.md']
include_dirs = ['src', 'server', 'tests']

with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
    for fname in include_files:
        fpath = os.path.join(root, fname)
        if os.path.isfile(fpath):
            zf.write(fpath, arcname=os.path.join('campuspulse', fname))
    favicon_path = os.path.join(root, 'public', 'favicon.svg')
    if os.path.isfile(favicon_path):
        zf.write(favicon_path, arcname=os.path.join('campuspulse', 'public', 'favicon.svg'))
    for dname in include_dirs:
        ddir = os.path.join(root, dname)
        if not os.path.isdir(ddir):
            continue
        for dirpath, _, filenames in os.walk(ddir):
            for fn in filenames:
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, root)
                zf.write(full, arcname=os.path.join('campuspulse', rel))
`;
execFileSync('python3', ['-c', pyScript], { stdio: 'inherit', cwd: root });

console.log('Generated:', htmlOutPath, `${(fs.statSync(htmlOutPath).size / (1024 * 1024)).toFixed(2)} MB`);
console.log('Generated:', zipOutPath, `${(fs.statSync(zipOutPath).size / (1024 * 1024)).toFixed(2)} MB`);
