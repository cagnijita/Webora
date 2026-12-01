import {createOpenAI} from '@ai-sdk/openai'
import { generateObject } from 'ai';
import pMap from "p-map";
import { FileCodeSchema, FilePlanSchema, RevisionResultSchema } from './aiSchemas.js';
import { buildFileCodeSystem, FILE_PLAN_SYSTEM, REVISE_SYSTEM } from './prompts.js';
import { el } from 'zod/v4/locales';
import { normalizeContent } from './contentNormalizer.js';
import { validateAndFixCode, validateRevisionContent, validateSyntax } from './codeValidator.js';
import { hashContent } from './diff.js';

// --- OpenRouter Model Client Setup ---
const MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";
const MAX_CONCURRENCY = parseInt(process.env.AI_MAX_CONCURRENCY || "6", 10)

const openrouter = createOpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY,
})

const model = openrouter(MODEL);

// Repair a single file that failed syntax validation using OpenRouter
async function repairSingleFile(file, code, parseError, allFiles, prompt) {
    const system = buildFileCodeSystem(allFiles);
    const repairPrompt = `Project: ${prompt}\n\n` +
        `The previously generated code for file "${file.path}" has a syntax error:\n` +
        `Error: ${parseError}\n\n` +
        `Broken Code:\n\`\`\`jsx\n${code}\n\`\`\`\n\n` +
        `Please fix the syntax error and return the complete, valid corrected code for ${file.path}.`;

    console.log(`[AI Repair] Repairing syntax error in ${file.path}: ${parseError}`);
    const { object } = await generateObject({
        model,
        schema: FileCodeSchema,
        system,
        prompt: repairPrompt,
        maxRetries: 2,
    });

    let repairedCode = normalizeContent(object.code);
    const validation = validateAndFixCode(repairedCode, file.path, { allPlannedFiles: allFiles });
    return validation.code;
}

// Generate a single file's code
async function generateSingleFile(file, allFiles, prompt, alreadyGeneratedFiles){
     const system = buildFileCodeSystem(allFiles, alreadyGeneratedFiles);

     const userMsg = `Project: ${prompt}\n\nWrite the complete code for: ${file.path}\nPurpose: ${file.description}`;

     console.log(`[AI] Creating file: ${file.path}...`);
     const { object } = await generateObject({
        model,
        schema: FileCodeSchema,
        system,
        prompt: userMsg,
        maxRetries: 2,
     })

     let code = normalizeContent(object.code);

     if(code.trim().length === 0){
        throw new Error("Generated code is empty after normalization");
     }

     // Apply post-generation validation and auto-fixing
     let validation = validateAndFixCode(code, file.path, {allPlannedFiles: allFiles});
     code = validation.code;

     if(validation.warnings.length > 0){
        console.log(`[Validator] Code adjustments for ${file.path}:\n  - ${validation.warnings.join("\n  - ")}`);
     }

     // Validate JS/JSX syntax with Babel parser and repair up to 2 times if invalid
     let syntaxCheck = validateSyntax(code, file.path);
     let repairAttempts = 0;
     const maxRepairAttempts = 2;

     while (!syntaxCheck.valid && repairAttempts < maxRepairAttempts) {
         repairAttempts++;
         console.warn(`[Validator] Syntax error in ${file.path} (attempt ${repairAttempts}/${maxRepairAttempts}): ${syntaxCheck.error} (line ${syntaxCheck.line})`);
         try {
             code = await repairSingleFile(file, code, syntaxCheck.error, allFiles, prompt);
             syntaxCheck = validateSyntax(code, file.path);
         } catch (repairErr) {
             console.error(`[AI Repair Error] Failed repair attempt ${repairAttempts} for ${file.path}: ${repairErr.message}`);
         }
     }

     if (!syntaxCheck.valid) {
         throw new Error(`Syntax validation failed for ${file.path} after ${maxRepairAttempts} repair attempts: ${syntaxCheck.error} (line ${syntaxCheck.line})`);
     }

     console.log(`[AI] Created file: ${file.path} (${code.length} chars)`);
     return {path: file.path, code}
}

// Generate project files: plan first, then build files in order with fallback retries
export async function generateProject(prompt, callbacks){
    // Phase 1: Plan
    console.log(`[AI] Phase 1: Planning file structure for: "${prompt.slice(0,80)}..."`);
    const { object: plan } = await generateObject({
        model,
        schema: FilePlanSchema,
        system: FILE_PLAN_SYSTEM,
        prompt: `Plan a React website for: ${prompt}`,
        maxRetries: 2,
    });

    if(!plan.files.find((f)=> f.path === "/App.js")){
        plan.files.unshift({
            path: "/App.js",
            description: "Main application entry point",
            exports: "default App",
            imports: ["./styles.css"],
        })
    }

    if(!plan.files.find((f)=> f.path === "/styles.css")){
        plan.files.push({
             path: "/styles.css",
            description: "Global CSS: Google Font import, keyframe animations, utility classes",
            exports: "none",
            imports: [],
        })
    }

    if(callbacks?.onPlan){
        await callbacks.onPlan(plan)
    }

    console.log(`[AI] Phase 2: Generating ${plan.files.length} files in parallel (concurrency=${MAX_CONCURRENCY}): ${plan.files.map((f)=> f.path).join(", ")}`);


    const files = {};
    let pendingFiles = plan.files.map((f)=>({...f}));

    const maxRetryRounds = 2;

    for (let round = 0; round <= maxRetryRounds; round++) {
        if(pendingFiles.length === 0) break;

        if(round > 0){
            console.log(
                `[AI] Retry round ${round}/${maxRetryRounds} for ${pendingFiles.length} failed files: ${pendingFiles.map((f) => f.path).join(", ")}`,
            );
        }

        const results = await pMap(
            pendingFiles,
            async (file) => {
                try {
                    if (callbacks?.onFileStart){
                        await callbacks.onFileStart(file.path)
                    }

                    const singleResult = await generateSingleFile(file, plan.files, prompt, files)

                    if(callbacks?.onFileComplete){
                        await callbacks.onFileComplete(file.path, singleResult.code)
                    }
                    return {success: true, file, result: singleResult }
                } catch (err) {
                    return { success: false, file, error: err };
                }
            },
            {concurrency: MAX_CONCURRENCY},
        )

         const failedFiles = [];
         for (const entry of results) {
            if (entry.success) {
                const { path, code } = entry.result;
                files[path.startsWith("/") ? path : "/" + path] = code;
            }else{
                console.warn(`[AI] File ${entry.file.path} failed in round ${round}: ${entry.error?.message || entry.error}`);
                failedFiles.push(entry.file)
            }
         }
         pendingFiles = failedFiles;
    }

    if(pendingFiles.length > 0){
        const failedPaths = pendingFiles.map((f)=>f.path).join(", ");
        console.error(`[AI] Failed to generate ${pendingFiles.length} files after all retry rounds: ${failedPaths}`);

        const appFile = pendingFiles.find((f) => f.path === "/App.js");
        if (appFile){
            const ext = appFile.path.split(".").pop()?.toLowerCase();

            if(ext === "css"){
                files[appFile.path] = `/* ${appFile.description} — Generation failed, please retry */\n`
            }else{
                files[appFile.path] = "import React from 'react';\n\n" + 
                `// ⚠️ This file could not be generated. Please retry.\n` +
                `// Purpose: ${appFile.description}\n\n` + 
                "export default function Placeholder() {\n" +
                "  return (\n" +
                    "    <div className='p-8 text-center text-zinc-400'>\n" +
                    "      <p>⚠️ Component failed to generate. Please try again.</p>\n" +
                    "    </div>\n" +
                    "  );\n" +
                    "}\n";
            }
        }

    }

    if(!files["/App.js"]){
        throw new Error("AI did not generate /App.js entry point");
    }

    return {files, description: plan.projectDescription}
}

// Validate and repair affected JavaScript/JSX files after revision operations are applied
export async function validateAndRepairRevisedFiles(files, operations, prompt) {
    const updatedFiles = { ...files };
    const allFilesList = Object.keys(updatedFiles).map((p) => ({ path: p }));

    for (const op of operations) {
        if (!op || !op.path) continue;
        if (op.op !== "create" && op.op !== "update") continue;

        const rawPath = op.path;
        const pathWithSlash = rawPath.startsWith("/") ? rawPath : "/" + rawPath;
        const pathWithoutSlash = rawPath.startsWith("/") ? rawPath.slice(1) : rawPath;

        const actualKey = updatedFiles[pathWithSlash] ? pathWithSlash : (updatedFiles[pathWithoutSlash] ? pathWithoutSlash : pathWithSlash);
        const isJS = actualKey.endsWith(".js") || actualKey.endsWith(".jsx") || actualKey.endsWith(".mjs") || actualKey.endsWith(".cjs");
        if (!isJS) continue;

        const fileEntry = updatedFiles[actualKey];
        if (!fileEntry) continue;

        let code = fileEntry.content;
        let syntaxCheck = validateSyntax(code, actualKey);
        let repairAttempts = 0;
        const maxRepairAttempts = 2;

        while (!syntaxCheck.valid && repairAttempts < maxRepairAttempts) {
            repairAttempts++;
            console.warn(`[Validator] Syntax error in revised file ${actualKey} (attempt ${repairAttempts}/${maxRepairAttempts}): ${syntaxCheck.error} (line ${syntaxCheck.line})`);
            try {
                code = await repairSingleFile({ path: actualKey }, code, syntaxCheck.error, allFilesList, prompt);
                syntaxCheck = validateSyntax(code, actualKey);
            } catch (repairErr) {
                console.error(`[AI Repair Error] Failed revision repair attempt ${repairAttempts} for ${actualKey}: ${repairErr.message}`);
                if (repairAttempts >= maxRepairAttempts) {
                    throw repairErr;
                }
            }
        }

        if (!syntaxCheck.valid) {
            throw new Error(`Syntax validation failed for revised file ${actualKey} after ${maxRepairAttempts} repair attempts: ${syntaxCheck.error} (line ${syntaxCheck.line})`);
        }

        updatedFiles[actualKey] = {
            content: code,
            hash: hashContent(code),
        };
    }

    return updatedFiles;
}

export async function reviseProject(prompt, manifest, relevantFiles, recentMessages){
    const contextParts = [];

    contextParts.push("## Current Project Files (manifest)");
    contextParts.push("```");
    for (const f of manifest) {
        contextParts.push(`${f.path} (${f.hash}, ${f.size}B)`)
    }
    contextParts.push("```");

    if(Object.keys(relevantFiles).length > 0){
        contextParts.push("\n## File Contents (for reference)");
        for (const [path, content] of Object.entries(relevantFiles)) {
        contextParts.push(`\n### ${path}\n\`\`\`\n${content}\n\`\`\``)
    }
    }

    if(recentMessages.length > 0){
        contextParts.push("\n## Recent Conversation");
        for (const msg of recentMessages.slice(-3)) {
        contextParts.push(`${msg.role}: ${msg.content}`)
    }
    }

    contextParts.push(`\n## Revision Request\n${prompt}`);

    console.log("[AI] Revising project...");

    const { object: rawParsed } = await generateObject({
        model,
        schema: RevisionResultSchema,
        system: REVISE_SYSTEM,
        prompt: contextParts.join("\n"),
        maxRetries: 2
    })

    if(rawParsed && Array.isArray(rawParsed.operations)){
        rawParsed.operations = rawParsed.operations.map((op)=>{
            if(!op || typeof op !== "object") return op;

            let opStr = String(op.op || "").trim().toLowerCase();

            if(["create", "add", "new"].includes(opStr)) op.op = "create";
            else if (["update", "edit", "modify", "patch"].includes(opStr)) op.op = "update";
            else if (["delete", "remove", "del", "rm"].includes(opStr)) op.op = "delete";

            if(op.path && typeof op.path === "string" && !op.path.startsWith("/")){
                op.path = "/" + op.path;
            }

            if (op.content) op.content = normalizeContent(op.content);
            if (op.search) op.search = normalizeContent(op.search);
            if (op.replace) op.replace = normalizeContent(op.replace);

            if (op.op === "create" && op.content){
                const validation = validateRevisionContent(op.content, op.path, "create");
                op.content = validation.content;
                if(validation.warnings.length > 0){
                    console.log(`[Validator] Revision Create adjustments for ${op.path}:\n  - ${validation.warnings.join("\n  - ")}`);
                }
            }else if(op.op === "update" && op.replace){
                 const validation = validateRevisionContent(op.replace, op.path, "update");
                 op.replace = validation.content;
                 if(validation.warnings.length > 0){
                    console.log(`[Validator] Revision Update adjustments for ${op.path}:\n  - ${validation.warnings.join("\n  - ")}`);
                 }
            }
            return op;
        })
    }
    return rawParsed;
}