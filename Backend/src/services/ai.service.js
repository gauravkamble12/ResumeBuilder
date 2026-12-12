const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
const { z } = require("zod");
const { AVAILABLE_TEMPLATES, renderResumeHtml } = require("./resumeTemplates");

const NVIDIA_BASE_URL = (process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/+$/, "");

// Candidate NVIDIA NIM chat models ordered by priority. If the primary model encounters
// rate limits (429) or overload (503), the system retries with exponential backoff and
// falls back down active models (augmented dynamically from GET /v1/models).
const DEFAULT_CANDIDATE_MODELS = Array.from(new Set([
    ...(process.env.NVIDIA_MODEL ? [process.env.NVIDIA_MODEL.trim()] : []),
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    "nvidia/nemotron-3.5-bolt-e4b",
    "mistralai/mistral-large-4-1t-a52b",
    "z-ai/glm-5.3-flash"
].filter(Boolean)));

const NON_CHAT_MODEL_PATTERN = /embed|guard|safety|detector|translate|nvclip|pii|calibration|starcoder|cosmos|decider|gemma-3/i;
let cachedModels = { ids: null, expiresAt: 0 };

async function getCandidateModels(apiKey) {
    const now = Date.now();
    if (!cachedModels.ids || now >= cachedModels.expiresAt) {
        try {
            const res = await fetch(`${NVIDIA_BASE_URL}/models`, {
                headers: {
                    "Accept": "application/json",
                    "Authorization": `Bearer ${apiKey}`
                }
            });
            if (res.ok) {
                const payload = await res.json();
                const activeIds = (payload?.data || [])
                    .map((m) => m.id)
                    .filter((id) => id && !NON_CHAT_MODEL_PATTERN.test(id));
                if (activeIds.length > 0) {
                    cachedModels = { ids: activeIds, expiresAt: now + 10 * 60 * 1000 };
                }
            }
        } catch {
            // Fall back to static defaults if model discovery fails
        }
    }

    if (!cachedModels.ids) {
        return DEFAULT_CANDIDATE_MODELS;
    }

    const activeSet = new Set(cachedModels.ids);
    const prioritized = DEFAULT_CANDIDATE_MODELS.filter((id) => activeSet.has(id));
    const remaining = cachedModels.ids.filter((id) => !prioritized.includes(id));
    return [...prioritized, ...remaining.slice(0, 4)];
}

/**
 * Safely parse JSON returned by the LLM, stripping reasoning tags or markdown code fences if present.
 */
function cleanAndParseJson(text) {
    if (!text || typeof text !== "string") {
        throw new Error("Empty response received from AI model");
    }
    let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    if (cleaned.startsWith("```json")) {
        cleaned = cleaned.replace(/^```json\s*/i, "").replace(/\s*```$/, "");
    } else if (cleaned.startsWith("```")) {
        cleaned = cleaned.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }

    return JSON.parse(cleaned);
}

function buildJsonSchema(zodSchema) {
    const schema = z.toJSONSchema(zodSchema);
    delete schema.$schema;
    return schema;
}

async function requestNvidiaChatCompletion({ apiKey, model, messages, responseFormat, includeThinkingDisable = true, timeoutMs = 90000 }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const payload = {
            model,
            messages,
            temperature: 0,
            max_tokens: 6144
        };
        if (includeThinkingDisable) {
            payload.chat_template_kwargs = { enable_thinking: false };
        }
        if (responseFormat) {
            payload.response_format = responseFormat;
        }

        const res = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Authorization": `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const rawText = await res.text();
        let data = null;
        try {
            data = rawText ? JSON.parse(rawText) : null;
        } catch {
            data = null;
        }

        if (!res.ok) {
            const detail = data?.detail || data?.error?.message || data?.message || rawText || `HTTP ${res.status}`;
            const err = new Error(detail);
            err.status = res.status;
            throw err;
        }

        const choice = data?.choices?.[0];
        const content = choice?.message?.content;
        if (!content || typeof content !== "string") {
            throw new Error("Empty completion content returned by NVIDIA API");
        }
        if (choice?.finish_reason === "length") {
            throw new Error(`Response truncated at max_tokens by model "${model}"`);
        }
        return content;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Robust caller for NVIDIA NIM Chat Completions API that handles:
 * - Dynamic active model discovery via GET /v1/models
 * - Thinking disabled via chat_template_kwargs (with fallback if unsupported by a model)
 * - Progressive response_format fallback (json_schema -> json_object -> plain JSON prompt)
 * - 429 Too Many Requests / 503 Unavailable / 500+ with exponential backoff & jitter
 * - Automatic model failover down active candidate models
 */
async function callNvidiaWithRetryAndFallback({ systemPrompt, userPrompt, zodSchema, schemaName }, { maxRetries = 1 } = {}) {
    const apiKey = process.env.NVIDIA_API_KEY?.trim();
    if (!apiKey) {
        throw new Error("NVIDIA_API_KEY environment variable is not set");
    }

    const jsonSchema = buildJsonSchema(zodSchema);
    const schemaInstruction = `${systemPrompt}\n\nRespond ONLY with valid JSON matching this JSON Schema (no markdown, no extra text):\n${JSON.stringify(jsonSchema)}`;
    const candidateModels = await getCandidateModels(apiKey);
    let lastError = null;

    for (const model of candidateModels) {
        // 0 = json_schema, 1 = json_object, 2 = plain prompt (no response_format)
        let formatMode = 0;
        let includeThinkingDisable = true;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                const responseFormat =
                    formatMode === 0
                        ? { type: "json_schema", json_schema: { name: schemaName, schema: jsonSchema, strict: false } }
                        : formatMode === 1
                            ? { type: "json_object" }
                            : null;

                const content = await requestNvidiaChatCompletion({
                    apiKey,
                    model,
                    messages: [
                        { role: "system", content: schemaInstruction },
                        { role: "user", content: userPrompt }
                    ],
                    responseFormat,
                    includeThinkingDisable
                });

                const parsed = zodSchema.parse(cleanAndParseJson(content));
                return { parsed, modelUsed: model };
            } catch (err) {
                lastError = err;
                const errMsg = (err?.message || "").toLowerCase();
                const errStatus = err?.status || 0;

                if (errStatus === 401 || errStatus === 403) {
                    throw new Error(`NVIDIA API authentication failed (${errStatus}): ${err.message}`);
                }

                if (includeThinkingDisable && (errStatus === 400 || errStatus === 422) && /chat_template_kwargs|enable_thinking|extra_fields/i.test(errMsg)) {
                    includeThinkingDisable = false;
                    console.warn(`[NVIDIA] Model "${model}" rejected chat_template_kwargs; retrying without it.`);
                    attempt -= 1;
                    continue;
                }

                if (formatMode < 2 && (errStatus === 400 || errStatus === 422) && /response_format|json_schema|json_object|schema/i.test(errMsg)) {
                    formatMode += 1;
                    console.warn(`[NVIDIA] Model "${model}" rejected response_format; switching to fallback mode ${formatMode}.`);
                    attempt -= 1;
                    continue;
                }

                const isTransient =
                    errStatus === 429 ||
                    errStatus === 502 ||
                    errStatus === 503 ||
                    errStatus === 504 ||
                    errStatus === 500 ||
                    err?.name === "AbortError" ||
                    errMsg.includes("rate limit") ||
                    errMsg.includes("overloaded") ||
                    errMsg.includes("unavailable") ||
                    errMsg.includes("timeout");

                console.warn(
                    `[NVIDIA] Model "${model}" attempt ${attempt + 1}/${maxRetries + 1} failed: ${err.message || err}`
                );

                if (isTransient && attempt < maxRetries) {
                    const backoffMs = 1200 * Math.pow(2, attempt) + Math.floor(Math.random() * 400);
                    await new Promise((res) => setTimeout(res, backoffMs));
                } else {
                    break;
                }
            }
        }
        console.warn(`[NVIDIA] Falling back from model "${model}" to next candidate...`);
    }

    throw new Error(
        `AI service is currently experiencing high demand or is unavailable. Please try again in a few moments. (Details: ${
            lastError?.message || "All fallback models unavailable"
        })`
    );
}

const interviewReportSchema = z.object({
    matchScore: z.number().describe("A score between 0 and 100 indicating how well the candidate's profile matches the job description"),
    technicalQuestions: z.array(z.object({
        question: z.string().describe("The technical question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Technical questions that can be asked in the interview along with their intention and how to answer them"),
    behavioralQuestions: z.array(z.object({
        question: z.string().describe("The behavioral question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Behavioral questions that can be asked in the interview along with intention and model answer"),
    skillGaps: z.array(z.object({
        skill: z.string().describe("The skill which the candidate is lacking"),
        severity: z.enum(["low", "medium", "high"]).describe("How severe this skill gap is")
    })).describe("List of skill gaps in the candidate's profile along with their severity"),
    preparationPlan: z.array(z.object({
        day: z.number().describe("The day number in the preparation plan, starting from 1"),
        focus: z.string().describe("The main focus of this day in the preparation plan, e.g. data structures, system design, mock interview"),
        tasks: z.array(z.string()).describe("List of tasks to be done on this day to follow the preparation plan")
    })).describe("A day-wise preparation plan for the candidate to follow in order to prepare for the interview"),
    title: z.string().describe("The title of the job for which the interview report is created")
});

async function generateInterviewReport({ resume, selfDescription, jobDescription }) {
    const userPrompt = `Generate an interview preparation report for a candidate based on the following details:
Resume: ${resume || "Not provided"}
Self Description: ${selfDescription || "Not provided"}
Job Description: ${jobDescription || "Not provided"}`;

    const { parsed, modelUsed } = await callNvidiaWithRetryAndFallback({
        systemPrompt: "You are an expert technical interviewer and career coach.",
        userPrompt,
        zodSchema: interviewReportSchema,
        schemaName: "interview_report"
    });

    console.log(`[Interview] Report generated using ${modelUsed}`);
    parsed.matchScore = Math.max(0, Math.min(100, Math.round(parsed.matchScore)));
    return parsed;
}

// ── Structured Schema for strictly 1-page ATS resumes ────────────────────────
const structuredResumeSchema = z.object({
    fullName: z.string().describe("Candidate's full name"),
    title: z.string().describe("Target professional job title, tailored directly to the target role"),
    contact: z.object({
        email: z.string().describe("Professional email address"),
        phone: z.string().describe("Phone number"),
        location: z.string().describe("City, State or Country"),
        linkedin: z.string().optional().describe("LinkedIn profile URL or handle"),
        github: z.string().optional().describe("GitHub profile URL or handle"),
        portfolio: z.string().optional().describe("Portfolio or personal site URL")
    }),
    summary: z.string().describe("A high-impact, 2 to 3 sentence professional summary tailored specifically to the target job description keywords and required experience"),
    skills: z.array(z.object({
        category: z.string().describe("Skill category name, e.g. 'Languages', 'Frameworks & Libraries', 'Databases & Cloud', 'Developer Tools'"),
        items: z.array(z.string()).describe("Array of specific skills, strictly relevant to the target job")
    })).describe("3 to 4 categorized technical skills groups"),
    experience: z.array(z.object({
        role: z.string().describe("Job title / role"),
        company: z.string().describe("Company or organization name"),
        location: z.string().optional().describe("Location (e.g. Pune, India or Remote)"),
        dates: z.string().describe("Employment dates (e.g. Jan 2024 - Jun 2024)"),
        bullets: z.array(z.string()).describe("2 to 3 concise bullet points using action verbs and the Google XYZ formula: 'Accomplished [X] as measured by [Y], by doing [Z]'. Keep each bullet 1-2 lines.")
    })).describe("Top 2 to 3 most relevant work experiences (strictly limited to maintain 1-page layout)"),
    projects: z.array(z.object({
        name: z.string().describe("Project title"),
        techStack: z.string().describe("Technologies used, e.g. React.js, Node.js, MongoDB"),
        link: z.string().optional().describe("Live demo or repository link"),
        bullets: z.array(z.string()).describe("2 concise bullet points demonstrating technical depth and impact")
    })).describe("Top 2 relevant projects"),
    education: z.array(z.object({
        degree: z.string().describe("Degree and field of study, e.g. B.E. in Computer Engineering"),
        institution: z.string().describe("College / University name"),
        location: z.string().optional().describe("City, Country"),
        year: z.string().describe("Graduation year or date range, e.g. 2022 - 2026"),
        details: z.string().optional().describe("CGPA/GPA, honors, or relevant coursework")
    })).describe("Education entries (1 to 2 entries maximum)"),
    certifications: z.array(z.string()).optional().describe("1 to 2 relevant certifications or honors (optional)")
});

/**
 * Synthesizes candidate background + target job description into structured,
 * highly tailored resume data using NVIDIA NIM API with resilience & fallbacks.
 */
async function generateStructuredResumeData({ resume, selfDescription, jobDescription }) {
    const userPrompt = `Transform the candidate's raw profile into an outstanding, ATS-optimized, high-converting resume tailored directly to the target job description.

CRITICAL 1-PAGE DENSITY INSTRUCTIONS:
1. The resume MUST STRICTLY fit onto ONE SINGLE A4 PAGE.
2. Select only the top 2-3 most relevant experiences. Write exactly 2-3 concise, high-impact bullet points for each.
3. Every bullet point MUST follow the Google XYZ formula: "Accomplished [X] as measured by [Y], by doing [Z]" with metrics (%, $, time saved, latency reduction, user scale).
4. Feature only the top 2 most impressive projects with 2 concise bullet points each.
5. Categorize skills cleanly into 3-4 compact groups (Languages, Frameworks, Databases & Tools).
6. Craft an impactful 2-3 sentence Professional Summary embedding critical keywords from the target job description.
7. Omit unnecessary fluff, repetition, or irrelevant past activities.

Candidate Resume:
${resume || "Not provided"}

Candidate Self-Description:
${selfDescription || "Not provided"}

Target Job Description:
${jobDescription || "Not provided"}`;

    const { parsed, modelUsed } = await callNvidiaWithRetryAndFallback({
        systemPrompt: "You are a Principal Technical Recruiter and Executive Resume Writer at a top-tier tech firm (FAANG/Fortune 500).",
        userPrompt,
        zodSchema: structuredResumeSchema,
        schemaName: "structured_resume"
    });

    console.log(`[Resume] Structured resume data successfully generated using ${modelUsed}`);
    return parsed;
}

let sharedBrowserPromise = null;

function resolveSystemBrowserExecutablePath() {
    if (typeof process.env.PUPPETEER_EXECUTABLE_PATH === "string" && process.env.PUPPETEER_EXECUTABLE_PATH && fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
        return process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    const systemCandidates = process.platform === "win32"
        ? [
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
            process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe") : "",
            "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
            "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
        ]
        : process.platform === "darwin"
            ? [
                "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
            ]
            : [
                "/usr/bin/google-chrome",
                "/usr/bin/chromium",
                "/usr/bin/chromium-browser"
            ];

    return systemCandidates.find((candidate) => candidate && fs.existsSync(candidate)) || undefined;
}

async function getPdfBrowser() {
    if (sharedBrowserPromise) {
        try {
            const browser = await sharedBrowserPromise;
            if (browser.connected) {
                return browser;
            }
        } catch {
            sharedBrowserPromise = null;
        }
    }

    const systemExecutablePath = resolveSystemBrowserExecutablePath();

    sharedBrowserPromise = (async () => {
        const puppeteerMod = await import("puppeteer-core");
        const puppeteer = puppeteerMod.default || puppeteerMod;
        if (systemExecutablePath) {
            return puppeteer.launch({
                executablePath: systemExecutablePath,
                headless: true,
                args: [
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-gpu",
                    "--no-first-run"
                ]
            });
        }

        // Serverless / container fallback using @sparticuz/chromium
        const { default: chromium } = await import("@sparticuz/chromium");
        const executablePath = await chromium.executablePath();
        return puppeteer.launch({
            args: chromium.args,
            executablePath,
            headless: true
        });
    })();

    try {
        return await sharedBrowserPromise;
    } catch (err) {
        sharedBrowserPromise = null;
        throw err;
    }
}

async function closePdfBrowser() {
    if (!sharedBrowserPromise) return;
    try {
        const browser = await sharedBrowserPromise;
        await browser.close();
    } catch {
        // Ignore shutdown errors
    } finally {
        sharedBrowserPromise = null;
    }
}

/**
 * Puppeteer PDF generator tuned for single-page A4 output with automatic scale-to-fit.
 */
async function generatePdfFromHtml(htmlContent) {
    const browser = await getPdfBrowser();
    const page = await browser.newPage();

    try {
        await page.setViewport({
            width: 794,
            height: 1123,
            deviceScaleFactor: 2
        });

        await page.setContent(htmlContent, { waitUntil: "load" });

        // Compute content height vs printable A4 height (281mm after 8mm top/bottom @page margins)
        const scale = await page.evaluate(() => {
            const probe = document.createElement("div");
            probe.style.height = "281mm";
            probe.style.position = "absolute";
            probe.style.visibility = "hidden";
            document.body.appendChild(probe);
            const maxPrintablePx = probe.getBoundingClientRect().height;
            probe.remove();

            const pageEl = document.querySelector(".page");
            const contentHeightPx = pageEl ? pageEl.scrollHeight : document.body.scrollHeight;
            if (!maxPrintablePx || !contentHeightPx || contentHeightPx <= maxPrintablePx) {
                return 1;
            }
            const fitScale = (maxPrintablePx / contentHeightPx) * 0.985;
            return Math.max(0.7, Math.min(1, Number(fitScale.toFixed(3))));
        });

        const pdfBuffer = await page.pdf({
            format: "A4",
            printBackground: true,
            scale,
            pageRanges: "1",
            preferCSSPageSize: true,
            margin: {
                top: "8mm",
                bottom: "8mm",
                left: "10mm",
                right: "10mm"
            }
        });

        return pdfBuffer;
    } finally {
        await page.close();
    }
}

/**
 * Generates an ATS-optimized single-page PDF resume using the chosen template.
 * Accepts optional precomputed resumeData to avoid duplicate Gemini API calls.
 */
async function generateResumepdf({ resume, selfDescription, jobDescription, template = "harvard", resumeData: existingResumeData = null }) {
    const resumeData = existingResumeData || await generateStructuredResumeData({
        resume,
        selfDescription,
        jobDescription
    });

    const htmlContent = renderResumeHtml(resumeData, template);
    const pdfBuffer = await generatePdfFromHtml(htmlContent);

    return {
        pdfBuffer,
        htmlContent,
        resumeData
    };
}

/**
 * Generates only the HTML preview for the frontend.
 * Accepts optional precomputed resumeData to avoid duplicate Gemini API calls.
 */
async function generateResumeHtmlOnly({ resume, selfDescription, jobDescription, template = "harvard", resumeData: existingResumeData = null }) {
    const resumeData = existingResumeData || await generateStructuredResumeData({
        resume,
        selfDescription,
        jobDescription
    });
    const htmlContent = renderResumeHtml(resumeData, template);
    return { htmlContent, resumeData };
}

module.exports = {
    AVAILABLE_TEMPLATES,
    generateInterviewReport,
    generateStructuredResumeData,
    generateResumepdf,
    generateResumeHtmlOnly,
    renderResumeHtml,
    generatePdfFromHtml,
    closePdfBrowser
};
