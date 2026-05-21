import { buildEmployeeSchemaContext } from "./employeeSchemaContext";
import { sanitizeEmployeeQuestion } from "./inputSanitizer";

const DEFAULT_MODEL = "gemini-1.5-flash";

export interface GeminiEmployeeSqlResult {
  sql: string;
}

function extractCandidateText(responseData: any): string {
  const candidate = responseData?.candidates?.[0];
  if (!candidate) {
    return "";
  }

  const content = candidate.content;
  const textParts: string[] = [];

  const pushText = (value: unknown) => {
    if (typeof value === "string") {
      textParts.push(value);
    }
  };

  if (typeof content === "string") {
    pushText(content);
  }

  if (Array.isArray(content)) {
    for (const item of content) {
      if (typeof item === "string") {
        pushText(item);
        continue;
      }

      if (typeof item?.text === "string") {
        pushText(item.text);
      }

      if (Array.isArray(item?.parts)) {
        for (const part of item.parts) {
          pushText(part?.text);
        }
      }
    }
  }

  if (content && typeof content === "object" && !Array.isArray(content)) {
    if (typeof content.text === "string") {
      pushText(content.text);
    }

    if (Array.isArray(content.parts)) {
      for (const part of content.parts) {
        if (typeof part === "string") {
          pushText(part);
          continue;
        }

        pushText(part?.text);

        if (Array.isArray(part?.parts)) {
          for (const subPart of part.parts) {
            pushText(subPart?.text);
          }
        }
      }
    }
  }

  if (textParts.length > 0) {
    return textParts.join("").trim();
  }

  const output = responseData?.output;
  if (Array.isArray(output)) {
    for (const item of output) {
      pushText(item?.text);
      if (Array.isArray(item?.content)) {
        for (const contentItem of item.content) {
          pushText(contentItem?.text);
        }
      }
    }
  }

  return textParts.join("").trim();
}

function parseGeneratedJson(text: string): GeminiEmployeeSqlResult {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const jsonText = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const parsed = JSON.parse(jsonText);

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Gemini returned an invalid JSON payload.");
  }

  if (typeof parsed.sql !== "string") {
    throw new Error("Gemini did not return a SQL string.");
  }

  return {
    sql: parsed.sql.trim(),
  };
}

export async function generateEmployeeSql(question: string): Promise<GeminiEmployeeSqlResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const sanitizedQuestion = sanitizeEmployeeQuestion(question);
  const schemaContext = buildEmployeeSchemaContext();

  const payload = {
    system_instruction: {
      parts: [
        {
          text: [
            schemaContext,
            "",
            "Return JSON only. Do not add markdown, code fences, or commentary.",
            'The only required JSON property is "sql".',
          ].join("\n"),
        },
      ],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Employee question: ${sanitizedQuestion}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      topP: 1,
      topK: 1,
      maxOutputTokens: 512,
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "object",
        properties: {
          sql: {
            type: "string",
          },
        },
        required: ["sql"],
      },
    },
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
    }
  );

  const responseText = await response.text();
  let responseData: any;

  try {
    responseData = JSON.parse(responseText);
  } catch (error) {
    throw new Error(`Gemini returned a non-JSON response: ${responseText.slice(0, 200)}`);
  }

  if (!response.ok) {
    const errorMessage =
      responseData?.error?.message ||
      responseData?.message ||
      response.statusText ||
      "Gemini request failed.";
    throw new Error(errorMessage);
  }

  const candidateText = extractCandidateText(responseData);
  if (!candidateText) {
    throw new Error("Gemini returned an empty SQL payload.");
  }

  return parseGeneratedJson(candidateText);
}
