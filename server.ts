import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import multer from "multer";
import archiver from "archiver";
import unzipper from "unzipper";
import * as tar from "tar";
import fs from "fs-extra";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Configure multer for file uploads
  const upload = multer({ dest: "uploads/" });

  app.use(express.json());

  // API Routes
  app.post("/api/compress", upload.array("files"), async (req: any, res) => {
    const files = req.files;
    const format = req.body.format || "zip";
    const level = parseInt(req.body.level) || 9;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const extension = format === "tar" ? "tar" : format === "tgz" ? "tar.gz" : "zip";
    const archiveName = `archive-${Date.now()}.${extension}`;
    const outputPath = path.join(__dirname, "uploads", archiveName);
    const output = fs.createWriteStream(outputPath);
    
    let archive;
    if (format === "zip") {
      archive = archiver("zip", { zlib: { level } });
    } else {
      archive = archiver("tar", { gzip: format === "tgz", gzipOptions: { level } });
    }

    output.on("close", () => {
      res.json({ 
        message: "Compression complete", 
        downloadUrl: `/api/download/${archiveName}`,
        size: archive.pointer()
      });
    });

    archive.on("error", (err) => {
      res.status(500).json({ error: err.message });
    });

    archive.pipe(output);

    files.forEach((file: any) => {
      archive.file(file.path, { name: file.originalname });
    });

    await archive.finalize();

    files.forEach((file: any) => fs.remove(file.path).catch(console.error));
  });

  app.post("/api/extract-file", upload.single("file"), async (req: any, res) => {
    const file = req.file;
    const targetPath = req.body.path;
    if (!file || !targetPath) return res.status(400).json({ error: "Missing file or path" });

    try {
      if (file.originalname.endsWith(".zip")) {
        const directory = await unzipper.Open.file(file.path);
        const entry = directory.files.find(f => f.path === targetPath);
        if (entry) {
          res.attachment(path.basename(targetPath));
          entry.stream().pipe(res);
        } else {
          res.status(404).json({ error: "File not found in archive" });
        }
      } else if (file.originalname.endsWith(".tar") || file.originalname.endsWith(".gz")) {
        res.attachment(path.basename(targetPath));
        const extractor = tar.t({
          filter: (p) => p === targetPath,
          onentry: (entry) => {
            entry.pipe(res);
          }
        });
        fs.createReadStream(file.path).pipe(extractor);
      } else {
        res.status(400).json({ error: "Unsupported archive format for extraction" });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/inspect", upload.single("file"), async (req: any, res) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file uploaded" });

    try {
      const contents: any[] = [];
      if (file.originalname.endsWith(".zip")) {
        const directory = await unzipper.Open.file(file.path);
        directory.files.forEach(f => {
          contents.push({ name: f.path, size: f.uncompressedSize, type: f.type });
        });
      } else if (file.originalname.endsWith(".tar") || file.originalname.endsWith(".gz")) {
        await tar.t({
          file: file.path,
          onentry: entry => {
            contents.push({ name: entry.path, size: entry.size, type: entry.type });
          }
        });
      }

      await fs.remove(file.path);
      res.json({ filename: file.originalname, contents });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/convert", upload.single("file"), async (req: any, res) => {
    const file = req.file;
    const targetFormat = req.body.format || "zip";
    if (!file) return res.status(400).json({ error: "No file uploaded" });

    const tempDir = path.join(__dirname, "uploads", `convert-${Date.now()}`);
    await fs.ensureDir(tempDir);

    try {
      // Extract
      if (file.originalname.endsWith(".zip")) {
        const directory = await unzipper.Open.file(file.path);
        await directory.extract({ path: tempDir });
      } else if (file.originalname.endsWith(".tar") || file.originalname.endsWith(".gz")) {
        await tar.x({ file: file.path, cwd: tempDir });
      }

      // Compress
      const extension = targetFormat === "tar" ? "tar" : targetFormat === "tgz" ? "tar.gz" : "zip";
      const archiveName = `converted-${Date.now()}.${extension}`;
      const outputPath = path.join(__dirname, "uploads", archiveName);
      const output = fs.createWriteStream(outputPath);
      
      let archive;
      if (targetFormat === "zip") {
        archive = archiver("zip", { zlib: { level: 9 } });
      } else {
        archive = archiver("tar", { gzip: targetFormat === "tgz", gzipOptions: { level: 9 } });
      }

      output.on("close", async () => {
        await fs.remove(tempDir);
        await fs.remove(file.path);
        res.json({ 
          message: "Conversion complete", 
          downloadUrl: `/api/download/${archiveName}`,
          size: archive.pointer()
        });
      });

      archive.on("error", (err) => {
        res.status(500).json({ error: err.message });
      });

      archive.pipe(output);
      archive.directory(tempDir, false);
      await archive.finalize();

    } catch (err: any) {
      await fs.remove(tempDir);
      await fs.remove(file.path);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/download/:filename", (req, res) => {
    const filePath = path.join(__dirname, "uploads", req.params.filename);
    if (fs.existsSync(filePath)) {
      res.download(filePath, (err) => {
        if (!err) {
          // Optional: delete after download
          // fs.remove(filePath).catch(console.error);
        }
      });
    } else {
      res.status(404).send("File not found");
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Ensure uploads directory exists
  await fs.ensureDir(path.join(__dirname, "uploads"));

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
