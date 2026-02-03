"use client";

import { useState } from "react";

export default function Home() {
  const [folderInput, setFolderInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success?: boolean;
    filesProcessed?: string[];
    extractedTexts?: { name: string; text: string }[];
    summary?: string;
    error?: string;
  } | null>(null);

  // Extract folder ID from URL or use as-is
  const extractFolderId = (input: string): string => {
    const match = input.match(/folders\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : input.trim();
  };

  const handleAnalyze = async () => {
    const folderId = extractFolderId(folderInput);
    if (!folderId) return;

    setLoading(true);
    setResult(null);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });

      const data = await response.json();
      setResult(data);
    } catch (error) {
      setResult({ error: "Failed to connect to server" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-4xl mx-auto p-8">
      <h1 className="text-3xl font-bold mb-2">Google Drive Analyzer</h1>
      <p className="text-gray-600 mb-8">
        Scan a public Google Drive folder and get AI-powered summary of documents
      </p>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <label className="block text-sm font-medium mb-2">
          Google Drive Folder ID or URL
        </label>
        <input
          type="text"
          value={folderInput}
          onChange={(e) => setFolderInput(e.target.value)}
          placeholder="Paste folder URL or ID..."
          className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        <p className="text-sm text-gray-500 mt-2">
          Example: https://drive.google.com/drive/folders/1ABC...xyz or just the ID
        </p>
        <button
          onClick={handleAnalyze}
          disabled={loading || !folderInput.trim()}
          className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "Analyzing..." : "Analyze Folder"}
        </button>
      </div>

      {loading && (
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center gap-3">
            <div className="animate-spin h-5 w-5 border-2 border-blue-600 border-t-transparent rounded-full"></div>
            <span>Downloading files and generating summary...</span>
          </div>
        </div>
      )}

      {result && (
        <div className="bg-white rounded-lg shadow p-6">
          {result.error ? (
            <div className="text-red-600">
              <strong>Error:</strong> {result.error}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Extracted Texts */}
              <div>
                <h2 className="text-lg font-semibold mb-3">Extracted Texts</h2>
                <div className="space-y-4">
                  {result.extractedTexts?.map((item, i) => (
                    <div key={i} className="border rounded-lg p-4 bg-gray-50">
                      <h3 className="font-medium text-blue-600 mb-2">{item.name}</h3>
                      <pre className="text-sm text-gray-700 whitespace-pre-wrap font-mono bg-white p-3 rounded border">
                        {item.text}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary */}
              <div className="border-t pt-6">
                <h2 className="text-lg font-semibold mb-3">Overall Summary</h2>
                <div className="prose prose-sm max-w-none whitespace-pre-wrap bg-green-50 p-4 rounded-lg border border-green-200">
                  {result.summary}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
