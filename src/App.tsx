import React, { useState, useRef } from "react";
import { 
  FolderArchive, 
  FileArchive, 
  Upload, 
  Download, 
  List, 
  X, 
  CheckCircle2, 
  AlertCircle,
  FileText,
  Folder,
  ChevronRight,
  Activity,
  Terminal
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface LogEntry {
  id: string;
  timestamp: string;
  message: string;
  type: "info" | "success" | "error";
}

interface ArchiveContent {
  name: string;
  size: number;
  type: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<"compress" | "extract" | "inspect">("compress");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [inspectData, setInspectData] = useState<{ filename: string; contents: ArchiveContent[]; rawFile?: File } | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  
  // Settings
  const [compressionLevel, setCompressionLevel] = useState(9);
  const [compressionFormat, setCompressionFormat] = useState<"zip" | "tar" | "tgz">("zip");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addLog = (message: string, type: "info" | "success" | "error" = "info") => {
    const newLog: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      message,
      type
    };
    setLogs(prev => [newLog, ...prev].slice(0, 50));
  };

  const clearLogs = () => setLogs([]);

  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const mockEvent = { target: { files } } as unknown as React.ChangeEvent<HTMLInputElement>;
      handleFileUpload(mockEvent);
    }
  };

  const [searchTerm, setSearchTerm] = useState("");

  const filteredContents = inspectData?.contents.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsProcessing(true);
    setProgress(10);
    setDownloadUrl(null);
    setInspectData(null);

    const formData = new FormData();
    
    if (activeTab === "compress") {
      addLog(`Iniciando compressão (${compressionFormat.toUpperCase()}) de ${files.length} arquivos...`);
      Array.from(files).forEach((file: any) => formData.append("files", file));
      formData.append("format", compressionFormat);
      formData.append("level", compressionLevel.toString());
      
      try {
        const response = await fetch("/api/compress", {
          method: "POST",
          body: formData
        });
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        
        setProgress(100);
        addLog(`Compressão concluída: ${data.message}`, "success");
        setDownloadUrl(data.downloadUrl);
      } catch (err: any) {
        addLog(`Erro: ${err.message}`, "error");
      }
    } else if (activeTab === "inspect" || activeTab === "extract") {
      const file = files[0];
      addLog(`Processando arquivo: ${file.name}...`);
      formData.append("file", file);
      
      try {
        const response = await fetch("/api/inspect", {
          method: "POST",
          body: formData
        });
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        
        setProgress(100);
        addLog(`${activeTab === "inspect" ? "Inspeção" : "Extração"} concluída: ${data.contents.length} itens encontrados`, "success");
        setInspectData({ ...data, rawFile: file });
      } catch (err: any) {
        addLog(`Erro: ${err.message}`, "error");
      }
    }

    setIsProcessing(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleExtractSingle = async (filePath: string) => {
    if (!inspectData?.rawFile) return;
    
    addLog(`Extraindo: ${filePath}...`);
    const formData = new FormData();
    formData.append("file", inspectData.rawFile);
    formData.append("path", filePath);

    try {
      const response = await fetch("/api/extract-file", {
        method: "POST",
        body: formData
      });
      
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Erro na extraction");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filePath.split("/").pop() || "extracted_file";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      addLog(`Arquivo extraído com sucesso: ${filePath}`, "success");
    } catch (err: any) {
      addLog(`Erro ao extrair: ${err.message}`, "error");
    }
  };

  const handleConvert = async (format: "zip" | "tar" | "tgz") => {
    if (!inspectData?.rawFile) return;
    
    setIsProcessing(true);
    setProgress(30);
    addLog(`Convertendo para ${format.toUpperCase()}...`);

    const formData = new FormData();
    formData.append("file", inspectData.rawFile);
    formData.append("format", format);

    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        body: formData
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      
      setProgress(100);
      addLog(`Conversão concluída!`, "success");
      setDownloadUrl(data.downloadUrl);
      setInspectData(null);
    } catch (err: any) {
      addLog(`Erro na conversão: ${err.message}`, "error");
    }
    setIsProcessing(false);
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-[#161b22] border-r border-white/5 p-6 flex flex-col gap-8">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-cyan-500/20 rounded-lg">
            <FolderArchive className="text-cyan-400 w-6 h-6" />
          </div>
          <h1 className="font-bold text-xl tracking-tight text-white">Ultra Archive</h1>
        </div>

        <nav className="flex flex-col gap-2">
          <button 
            onClick={() => { setActiveTab("compress"); setInspectData(null); setDownloadUrl(null); }}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === "compress" ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "text-slate-400 hover:text-slate-200 hover:bg-white/5"}`}
          >
            <FileArchive size={20} />
            <span className="font-medium">Compactar</span>
          </button>
          <button 
            onClick={() => { setActiveTab("extract"); setInspectData(null); setDownloadUrl(null); }}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === "extract" ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "text-slate-400 hover:text-slate-200 hover:bg-white/5"}`}
          >
            <Download size={20} />
            <span className="font-medium">Extrair</span>
          </button>
          <button 
            onClick={() => { setActiveTab("inspect"); setInspectData(null); setDownloadUrl(null); }}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === "inspect" ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "text-slate-400 hover:text-slate-200 hover:bg-white/5"}`}
          >
            <List size={20} />
            <span className="font-medium">Inspecionar</span>
          </button>
        </nav>

        {activeTab === "compress" && (
          <div className="flex flex-col gap-4 p-4 bg-white/5 rounded-xl border border-white/5">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Configurações</p>
            <div className="flex flex-col gap-2">
              <label className="text-sm text-slate-300">Formato</label>
              <select 
                value={compressionFormat}
                onChange={(e) => setCompressionFormat(e.target.value as any)}
                className="bg-[#0d1117] border border-white/10 rounded-lg px-2 py-1 text-sm text-white outline-none focus:border-cyan-500"
              >
                <option value="zip">ZIP</option>
                <option value="tar">TAR</option>
                <option value="tgz">TAR.GZ</option>
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm text-slate-300 flex justify-between">
                Nível <span>{compressionLevel}</span>
              </label>
              <input 
                type="range" 
                min="0" 
                max="9" 
                value={compressionLevel}
                onChange={(e) => setCompressionLevel(parseInt(e.target.value))}
                className="accent-cyan-500"
              />
            </div>
          </div>
        )}

        <div className="mt-auto pt-6 border-t border-white/5">
          <div className="flex items-center gap-2 text-xs text-slate-500 uppercase tracking-widest font-bold mb-4">
            <Activity size={14} />
            Status do Sistema
          </div>
          <div className="flex items-center gap-2 text-sm text-emerald-400">
            <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
            Servidor Online
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-h-screen">
        <div className="max-w-4xl mx-auto flex flex-col gap-8">
          
          {/* Header Section */}
          <header>
            <h2 className="text-3xl font-bold text-white mb-2">
              {activeTab === "compress" ? "Compactar Arquivos" : activeTab === "extract" ? "Extrair Arquivo" : "Inspecionar Arquivo"}
            </h2>
            <p className="text-slate-400">
              {activeTab === "compress" 
                ? "Selecione um ou mais arquivos para criar um pacote otimizado." 
                : activeTab === "extract"
                ? "Envie um arquivo comprimido para extrair seus itens individualmente."
                : "Visualize o conteúdo de arquivos ZIP, TAR ou GZ sem extrair."}
            </p>
          </header>

          {/* Action Area */}
          <section 
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`glass rounded-2xl p-8 flex flex-col items-center justify-center border-dashed border-2 transition-all min-h-[300px] relative overflow-hidden ${isDragging ? "border-cyan-500 bg-cyan-500/5" : "border-white/10"}`}
          >
            <AnimatePresence mode="wait">
              {!isProcessing && !inspectData && !downloadUrl && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col items-center text-center gap-4"
                >
                  <div className="p-6 bg-cyan-500/10 rounded-full text-cyan-400 mb-2">
                    <Upload size={48} />
                  </div>
                  <div>
                    <p className="text-lg font-medium text-slate-200">Arraste seus arquivos aqui</p>
                    <p className="text-sm text-slate-500">ou clique para selecionar do seu dispositivo</p>
                  </div>
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary mt-4"
                  >
                    Selecionar Arquivos
                  </button>
                  <input 
                    type="file" 
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    multiple={activeTab === "compress"}
                    className="hidden"
                  />
                </motion.div>
              )}

              {isProcessing && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="w-full max-w-md flex flex-col items-center gap-6"
                >
                  <div className="relative w-24 h-24">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="48"
                        cy="48"
                        r="40"
                        stroke="currentColor"
                        strokeWidth="8"
                        fill="transparent"
                        className="text-white/5"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r="40"
                        stroke="currentColor"
                        strokeWidth="8"
                        fill="transparent"
                        strokeDasharray={251.2}
                        strokeDashoffset={251.2 - (251.2 * progress) / 100}
                        className="text-cyan-500 transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center font-bold text-xl">
                      {progress}%
                    </div>
                  </div>
                  <div className="text-center">
                    <p className="font-medium text-slate-200 animate-pulse">Processando...</p>
                    <p className="text-sm text-slate-500">Isso pode levar alguns segundos</p>
                  </div>
                </motion.div>
              )}

              {downloadUrl && (
                <motion.div 
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="flex flex-col items-center gap-6"
                >
                  <div className="p-6 bg-emerald-500/10 rounded-full text-emerald-400">
                    <CheckCircle2 size={64} />
                  </div>
                  <div className="text-center">
                    <h3 className="text-xl font-bold text-white">Pronto!</h3>
                    <p className="text-slate-400">Seu arquivo foi processado com sucesso.</p>
                  </div>
                  <div className="flex gap-3">
                    <a href={downloadUrl} className="btn-primary">
                      <Download size={20} />
                      Baixar Arquivo
                    </a>
                    <button onClick={() => setDownloadUrl(null)} className="btn-secondary">
                      Novo Arquivo
                    </button>
                  </div>
                </motion.div>
              )}

              {inspectData && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="w-full"
                >
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-4 gap-4">
                    <div className="flex flex-col">
                      <h3 className="font-bold text-white flex items-center gap-2">
                        <FileText size={18} className="text-cyan-400" />
                        {inspectData.filename}
                      </h3>
                      <p className="text-xs text-slate-500">{inspectData.contents.length} itens encontrados</p>
                    </div>
                    <div className="flex items-center gap-3 w-full md:w-auto">
                      <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1 border border-white/5">
                        <span className="text-[10px] text-slate-500 uppercase font-bold px-2">Converter:</span>
                        <button onClick={() => handleConvert("zip")} className="px-2 py-1 text-[10px] bg-cyan-500/10 text-cyan-400 rounded hover:bg-cyan-500/20 transition-all">ZIP</button>
                        <button onClick={() => handleConvert("tar")} className="px-2 py-1 text-[10px] bg-cyan-500/10 text-cyan-400 rounded hover:bg-cyan-500/20 transition-all">TAR</button>
                        <button onClick={() => handleConvert("tgz")} className="px-2 py-1 text-[10px] bg-cyan-500/10 text-cyan-400 rounded hover:bg-cyan-500/20 transition-all">TGZ</button>
                      </div>
                      <div className="relative flex-1 md:w-48">
                        <input 
                          type="text" 
                          placeholder="Filtrar arquivos..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="w-full bg-black/40 border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-sm text-white outline-none focus:border-cyan-500 transition-all"
                        />
                        <List size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                      </div>
                      <button onClick={() => { setInspectData(null); setSearchTerm(""); }} className="text-slate-500 hover:text-white shrink-0">
                        <X size={20} />
                      </button>
                    </div>
                  </div>
                  <div className="bg-black/20 rounded-xl border border-white/5 max-h-[400px] overflow-y-auto scrollbar-hide">
                    <table className="w-full text-left text-sm">
                      <thead className="sticky top-0 bg-[#161b22] border-b border-white/10">
                        <tr>
                          <th className="px-4 py-3 font-semibold text-slate-400">Nome</th>
                          <th className="px-4 py-3 font-semibold text-slate-400">Tamanho</th>
                          {activeTab === "extract" && <th className="px-4 py-3 font-semibold text-slate-400 text-right">Ação</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredContents.length === 0 ? (
                          <tr>
                            <td colSpan={activeTab === "extract" ? 3 : 2} className="px-4 py-8 text-center text-slate-500 italic">
                              Nenhum arquivo corresponde à sua busca.
                            </td>
                          </tr>
                        ) : (
                          filteredContents.map((item, idx) => (
                            <tr key={idx} className="hover:bg-white/5 transition-colors">
                              <td className="px-4 py-3 flex items-center gap-2 text-slate-300">
                                {item.type === "directory" ? <Folder size={14} className="text-amber-400" /> : <FileText size={14} className="text-slate-500" />}
                                <span className="truncate max-w-[200px] md:max-w-md" title={item.name}>{item.name}</span>
                              </td>
                              <td className="px-4 py-3 text-slate-500 font-mono whitespace-nowrap">
                                {formatSize(item.size)}
                              </td>
                              {activeTab === "extract" && (
                                <td className="px-4 py-3 text-right">
                                  {item.type !== "directory" && (
                                    <button 
                                      onClick={() => handleExtractSingle(item.name)}
                                      className="p-1.5 bg-cyan-500/10 text-cyan-400 rounded-lg hover:bg-cyan-500/20 transition-all"
                                      title="Extrair este arquivo"
                                    >
                                      <Download size={14} />
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Log Area */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-400 font-bold text-xs uppercase tracking-widest">
                <Terminal size={14} />
                Console de Operações
              </div>
              <button 
                onClick={clearLogs}
                className="text-[10px] text-slate-600 hover:text-slate-400 uppercase tracking-widest font-bold transition-colors"
              >
                Limpar Console
              </button>
            </div>
            <div className="bg-[#0d1117] rounded-xl border border-white/5 p-4 font-mono text-sm h-48 overflow-y-auto flex flex-col-reverse gap-2 scrollbar-hide">
              {logs.length === 0 ? (
                <div className="text-slate-700 italic">Nenhuma operação realizada ainda...</div>
              ) : (
                logs.map(log => (
                  <div key={log.id} className="flex gap-3">
                    <span className="text-slate-600 shrink-0">[{log.timestamp}]</span>
                    <span className={`
                      ${log.type === "success" ? "text-emerald-400" : ""}
                      ${log.type === "error" ? "text-rose-400" : ""}
                      ${log.type === "info" ? "text-slate-400" : ""}
                    `}>
                      {log.type === "info" ? "[*]" : log.type === "success" ? "[✓]" : "[!]" } {log.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}

