/*
 * Assemble l'application en un seul fichier autonome : dist/nounou.html.
 *
 *   npm run build   construit une fois
 *   npm run dev     reconstruit à chaque modification des sources
 *
 * esbuild regroupe src/main.js et src/style.css avec tout ce qu'ils importent ;
 * le résultat est inséré dans le gabarit src/index.html.
 */
import { context } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const surveiller = process.argv.includes("--watch");
const SORTIE = "dist/nounou.html";

const assembler = {
  name: "assembler",
  setup(build) {
    build.onEnd(async (resultat) => {
      if (resultat.errors.length) return;
      const contenu = (extension) => resultat.outputFiles.find((f) => f.path.endsWith(extension)).text;
      const gabarit = await readFile("src/index.html", "utf8");
      const page = gabarit
        .replace("<!--STYLE-->", () => "<style>\n" + contenu(".css") + "</style>")
        .replace("<!--SCRIPT-->", () => "<script>\n" + contenu(".js") + "</script>");
      await mkdir("dist", { recursive: true });
      await writeFile(SORTIE, page);
      console.log(SORTIE + " : " + Math.round(page.length / 1024) + " ko");
    });
  },
};

const ctx = await context({
  entryPoints: { app: "src/main.js", style: "src/style.css" },
  bundle: true,
  format: "iife",
  target: ["chrome100", "edge100", "firefox100", "safari15"],
  charset: "utf8",
  minify: !surveiller,
  write: false,
  outdir: "dist",
  logLevel: "warning",
  plugins: [assembler],
});

if (surveiller) {
  await ctx.watch();
  console.log("En attente de modifications dans src/ … (Ctrl+C pour arrêter)");
} else {
  await ctx.rebuild();
  await ctx.dispose();
}
