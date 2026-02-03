import { google } from "googleapis";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";

const SUPPORTED_TYPES = ["image/jpeg", "image/webp", "application/pdf"];

export async function POST(request: NextRequest) {
  try {
    const { folderId } = await request.json();

    if (!folderId) {
      return NextResponse.json(
        { error: "Folder ID is required" },
        { status: 400 }
      );
    }

    const googleApiKey = process.env.GOOGLE_API_KEY;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (!googleApiKey || !geminiApiKey) {
      return NextResponse.json(
        { error: "API keys not configured" },
        { status: 500 }
      );
    }

    // Initialize Google Drive API
    const drive = google.drive({ version: "v3", auth: googleApiKey });

    // Get files from the folder
    const filesResponse = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "files(id, name, mimeType)",
      key: googleApiKey,
    });

    const files = filesResponse.data.files || [];

    if (files.length === 0) {
      return NextResponse.json(
        { error: "No files found in the folder" },
        { status: 404 }
      );
    }

    // Filter supported file types
    const supportedFiles = files.filter(
      (file) => file.mimeType && SUPPORTED_TYPES.includes(file.mimeType)
    );

    if (supportedFiles.length === 0) {
      return NextResponse.json(
        { error: "No supported files (jpg, webp, pdf) found" },
        { status: 404 }
      );
    }

    // Download files and prepare for Gemini
    const fileParts: { inlineData: { mimeType: string; data: string } }[] = [];
    const fileNames: string[] = [];

    for (const file of supportedFiles) {
      if (!file.id || !file.mimeType) continue;

      try {
        const response = await drive.files.get(
          { fileId: file.id, alt: "media", key: googleApiKey },
          { responseType: "arraybuffer" }
        );

        const buffer = Buffer.from(response.data as ArrayBuffer);
        const base64Data = buffer.toString("base64");

        fileParts.push({
          inlineData: {
            mimeType: file.mimeType,
            data: base64Data,
          },
        });
        fileNames.push(file.name || "unknown");
      } catch (downloadError) {
        console.error(`Failed to download file ${file.name}:`, downloadError);
      }
    }

    if (fileParts.length === 0) {
      return NextResponse.json(
        { error: "Failed to download any files" },
        { status: 500 }
      );
    }

    // Initialize Gemini
    const genAI = new GoogleGenerativeAI(geminiApiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

    // Step 1: Extract text from each document
    const extractedTexts: { name: string; text: string }[] = [];

    for (let i = 0; i < fileParts.length; i++) {
      const extractPrompt = `Извлеки ВЕСЬ текст из этого документа. Верни ТОЛЬКО извлечённый текст, ничего больше. Если текста нет, верни "Текст не найден".`;

      const extractResult = await model.generateContent([extractPrompt, fileParts[i]]);
      const extractedText = extractResult.response.text();

      extractedTexts.push({
        name: fileNames[i],
        text: extractedText,
      });
    }

    // Step 2: Generate summary from all texts
    const allTexts = extractedTexts.map(t => `=== ${t.name} ===\n${t.text}`).join("\n\n");

    const summaryPrompt = `Вот тексты, извлечённые из ${fileParts.length} документов:\n\n${allTexts}\n\nСоставь краткое общее резюме на русском языке, объединяющее ключевую информацию из всех документов.`;

    const summaryResult = await model.generateContent(summaryPrompt);
    const summary = summaryResult.response.text();

    return NextResponse.json({
      success: true,
      filesProcessed: fileNames,
      extractedTexts,
      summary,
    });
  } catch (error) {
    console.error("Analysis error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Analysis failed" },
      { status: 500 }
    );
  }
}
