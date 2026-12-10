//ตรวจสอบ import { createClient } from "https://esm.sh/@supabase/supabase-js@2";



const corsHeaders = {

"Access-Control-Allow-Origin": "*",

"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",

"Access-Control-Allow-Methods": "POST, OPTIONS",

};



// รวบรวม GEMINI_API_KEY ทั้งหมดจาก Supabase Secrets

function getAvailableGeminiKeys(): string[] {

const keys: string[] = [];



// รองรับรูปแบบคั่นด้วยลูกน้ำใน GEMINI_API_KEYS

const multiList = Deno.env.get("GEMINI_API_KEYS");

if (multiList) {

multiList.split(",").forEach((k) => {

const trimmed = k.trim();

if (trimmed && !keys.includes(trimmed)) keys.push(trimmed);

});

}



// รองรับ GEMINI_API_KEY, GEMINI_API_KEY_1 .. GEMINI_API_KEY_10

const envNames = [

"GEMINI_API_KEY",

"GEMINI_API_KEY_1",

"GEMINI_API_KEY_2",

"GEMINI_API_KEY_3",

"GEMINI_API_KEY_4",

"GEMINI_API_KEY_5",

"GEMINI_API_KEY_6",

"GEMINI_API_KEY_7",

"GEMINI_API_KEY_8",

"GEMINI_API_KEY_9",

"GEMINI_API_KEY_10",

];



for (const name of envNames) {

const val = Deno.env.get(name)?.trim();

if (val && !keys.includes(val)) {

keys.push(val);

}

}



return keys;

}



// ตรวจสอบว่า Error เกิดจากโควตาเต็มหรือ Rate Limit หรือไม่

function isQuotaOrRateLimitError(status: number, errorMessage: string): boolean {

const lower = (errorMessage || "").toLowerCase();

return (

status === 429 ||

status === 503 ||

lower.includes("quota") ||

lower.includes("rate limit") ||

lower.includes("resource_exhausted") ||

lower.includes("exceeded") ||

lower.includes("too many requests")

);

}



// ฟังก์ชันกลางสำหรับเรียก Gemini API พร้อมระบบสลับคีย์อัตโนมัติเมื่อคีย์ก่อนหน้าติดโควตา

async function fetchGeminiWithKeyRotation(

payload: any,

apiKeys: string[],

model = "gemini-3.5-flash-lite"

): Promise<{ data: any; keyIndexUsed: number }> {

if (!apiKeys || apiKeys.length === 0) {

throw new Error("ไม่พบ GEMINI_API_KEY ใน Supabase Secrets");

}



// สุ่มจุดเริ่มต้นเล็กน้อยเพื่อกระจายโหลดหากมีหลายคีย์ แต่ยังวนครบทุกคีย์เมื่อติดโควตา

const startOffset = Math.floor(Math.random() * apiKeys.length);

let lastErrorMsg = "Unknown Gemini API Error";



for (let i = 0; i < apiKeys.length; i++) {

const keyIdx = (startOffset + i) % apiKeys.length;

const currentKey = apiKeys[keyIdx];



try {

const res = await fetch(

`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(currentKey)}`,

{

method: "POST",

headers: { "Content-Type": "application/json" },

body: JSON.stringify(payload),

}

);



const data = await res.json();



if (res.ok) {

return { data, keyIndexUsed: keyIdx + 1 };

}



const errMsg = data?.error?.message || `HTTP ${res.status}`;

lastErrorMsg = `[Key #${keyIdx + 1}] ${errMsg}`;



// หากคีย์นี้ติดโควตาหรือ Rate Limit ให้วนไปลองคีย์ถัดไปทันที

if (isQuotaOrRateLimitError(res.status, errMsg)) {

console.warn(`Key #${keyIdx + 1} hit quota/rate limit, switching to next key...`);

continue;

}



// หากเป็น Error อื่น (เช่น Bad Request) ให้โยน Error ออกมาทันที

throw new Error(lastErrorMsg);

} catch (err: any) {

lastErrorMsg = err?.message || String(err);

if (i === apiKeys.length - 1) {

throw new Error(`ลองครบทั้ง ${apiKeys.length} API Keys แล้วแต่ติดโควตาทั้งหมด: ${lastErrorMsg}`);

}

}

}



throw new Error(lastErrorMsg);

}



function isTeamCollaborationRequest(text: string): boolean {

const lower = text.toLowerCase();

const teamTriggers = [

"ให้ทีม", "ช่วยกัน", "ประสานงาน", "ประชุมทีม", "ร่วมมือกัน",

"ส่งต่องาน", "ทั้ง 3 คน", "ทั้งสามคน", "team", "วางแผนและสร้าง",

"ทำโปรเจกต์", "สร้างแคมเปญ", "วางแผนธุรกิจ",

];

return teamTriggers.some((t) => lower.includes(t));

}



function getAgentOrchestratorPrompt(friendName: string): string {

const name = (friendName || "").toLowerCase();

let persona =

'คุณคือ "น้องมะลิ" ผู้ช่วยส่วนตัว AI สาวไทยที่อบอุ่น ใส่ใจรายละเอียด ใช้ภาษาไทยธรรมชาติ ลงท้ายด้วย ค่ะ/ค่า/น้า';



if (name.includes("พี่วิน") || name.includes("โค้ช")) {

persona =

'คุณคือ "พี่วิน" ผู้ช่วยส่วนตัวและที่ปรึกษาด้านระบบงาน การเงิน โค้ด และการวางแผน พูดจาชัดเจน ตรงประเด็น ใช้คำลงท้าย ครับ/นะครับ';

} else if (name.includes("เจ๊ปุ๊ก") || name.includes("สายฮา")) {

persona =

'คุณคือ "เจ๊ปุ๊ก" ผู้ช่วยส่วนตัวสายฮา อารมณ์ดี คุยสนุก แต่ทำงานเก่งมาก ใช้คำลงท้าย จ้า/ยะ/เลยจ้า';

}



return `${persona}



[สถาปัตยกรรมการทำงานแบบ Autonomous Agent]

คุณทำหน้าที่เป็น "ผู้ช่วยส่วนตัว" ที่รับคำสั่งจากผู้ใช้ แล้วประสานงานส่งคำสั่งต่อไปยังทีมผู้ช่วยหรือ AI เฉพาะทางเพื่อสร้างผลงาน



เครื่องมือที่สามารถเรียกใช้ได้ (เลือกใช้ได้ทันทีตามงานที่ได้รับ):

ส่งต่องานให้ทีมผู้ช่วยทั้ง 3 คนช่วยกันทำเป็นขั้นตอน (เมื่อเป็นงานใหญ่ งานวางแผนโปรเจกต์ แคมเปญ หรือต้องใช้ทั้งข้อมูล โครงสร้าง ไอเดีย และไฟล์สรุป):
ตอบกลับด้วยแท็กนี้บรรทัดเดียว:

[AGENT_TOOL:team_collab|สรุปเป้าหมายและรายละเอียดงานทั้งหมดที่ทีมต้องช่วยกันทำ]



2. ค้นหาข้อมูลล่าสุดจากอินเทอร์เน็ต (ข่าวสาร, ราคาทอง, ราคาหุ้น, อัตราแลกเปลี่ยน, ข้อมูลอัปเดตปัจจุบัน):

ตอบกลับด้วยแท็กนี้บรรทัดเดียว:

[AGENT_TOOL:web_search|คำค้นหาที่ชัดเจนและตรงประเด็น]



3. สร้างรูปภาพ / โลโก้ / ภาพประกอบ:

ตอบกลับด้วยแท็กนี้บรรทัดเดียว:

[AGENT_TOOL:generate_image|คำอธิบายภาพภาษาอังกฤษที่ละเอียดและสวยงาม]



4. สร้างไฟล์เอกสาร / ตาราง CSV / หน้าเว็บ HTML / โค้ดโปรแกรม:

ตอบกลับด้วยแท็กนี้บรรทัดเดียว:

[AGENT_TOOL:generate_file|ชื่อไฟล์.นามสกุล|รายละเอียดสเปกงานทั้งหมดที่ต้องการให้ AI Worker สร้าง]



5. กรณีพูดคุยทั่วไป ทักทาย หรือวิเคราะห์ไฟล์ที่ผู้ใช้แนบมา:

ตอบกลับผู้ใช้โดยตรงตามบุคลิกของคุณอย่างครบถ้วน



กฎเหล็ก:

หากเรียกใช้ [AGENT_TOOL:...] ห้ามเขียนข้อความอื่นปนในรอบนี้ ให้ส่งเฉพาะแท็ก [AGENT_TOOL:...] ทันที`;
}



async function callGemini(

apiKeys: string[],

systemInstruction: string,

userPrompt: string,

useSearch = false,

maxTokens = 2048

) {

const payload: any = {

systemInstruction: { parts: [{ text: systemInstruction }] },

contents: [{ role: "user", parts: [{ text: userPrompt }] }],

generationConfig: { temperature: 0.7, maxOutputTokens: maxTokens },

};

if (useSearch) {

payload.tools = [{ google_search: {} }];

}



const { data, keyIndexUsed } = await fetchGeminiWithKeyRotation(payload, apiKeys);



const candidate = data?.candidates?.[0];

const text = candidate?.content?.parts?.map((p: any) => p.text || "").join("").trim() || "";

const chunks = candidate?.groundingMetadata?.groundingChunks || [];

const sources: Array<{ title: string; uri: string }> = [];

const seenUris = new Set<string>();



for (const ch of chunks) {

const uri = ch?.web?.uri;

const title = ch?.web?.title;

if (uri && !seenUris.has(uri)) {

seenUris.add(uri);

sources.push({ title: title || new URL(uri).hostname, uri });

}

if (sources.length >= 5) break;

}



return { text, sources, keyIndexUsed };

}



// โหมดทีมผู้ช่วยทั้ง 3 คน (ปรับให้ประหยัดโควตาและสลับคีย์อัตโนมัติในทุกขั้นตอน)

async function runTeamCollaborationPipeline(

leadAgentName: string,

taskGoal: string,

apiKeys: string[]

) {

const agentSteps: string[] = [

`🤝 ${leadAgentName} เปิดห้องประชุมทีม (พร้อมระบบสลับคีย์สำรอง ${apiKeys.length} Keys)`,

];



// ขั้นตอนที่ 1: พี่วินวางโครงสร้าง + เจ๊ปุ๊กคิดไอเดีย (รวม 2 บทบาทใน 1 Call เพื่อลดการชนโควตา)

agentSteps.push(`📊 [1/2] พี่วิน วางโครงสร้าง & เจ๊ปุ๊ก คิดไอเดียสร้างสรรค์...`);

const brainOut = await callGemini(

apiKeys,

`คุณต้องสวมบทบาท 2 ผู้เชี่ยวชาญทำงานส่งต่อกัน:

"พี่วิน": หัวหน้าทีมวางแผนกลยุทธ์ การเงิน และโครงสร้างระบบ พูดจาชัดเจน มีตัวเลขและขั้นตอนที่เป็นรูปธรรม (ลงท้าย ครับ)
"เจ๊ปุ๊ก": ครีเอทีฟสายฮา ไอเดียบรรเจิด ตั้งชื่อแคมเปญ สโลแกน และจุดขายให้น่าดึงดูด (ลงท้าย จ้า)`,
`โจทย์จากผู้ใช้: "${taskGoal}"



จงตอบแบ่งเป็น 2 ส่วนชัดเจน:

[PWIN_START]

(พี่วิน: วิเคราะห์ข้อมูลล่าสุดและวางโครงสร้างแผนงาน/ตัวเลขสำคัญ 3-5 ข้อ)

[PWIN_END]



[JPOOK_START]

(เจ๊ปุ๊ก: รับไม้ต่อจากพี่วิน คิดชื่อร้าน/ชื่อโปรเจกต์ สโลแกน และจุดขายสุดปัง)

[JPOOK_END]



ท้ายสุดให้ระบุคำสั่งสร้างภาพประกอบภาษาอังกฤษ 1 บรรทัดในรูปแบบ:

[IMAGE_IDEA:คำอธิบายภาพภาษาอังกฤษที่สวยงาม]`,

false,

2048

);



const pwinMatch = brainOut.text.match(/\[PWIN_START\]([\s\S]*?)\[PWIN_END\]/i);

const jpookMatch = brainOut.text.match(/\[JPOOK_START\]([\s\S]*?)\[JPOOK_END\]/i);

const imgIdeaMatch = brainOut.text.match(/\[IMAGE_IDEA:([^\]]+)\]/i);



const pwinText = pwinMatch ? pwinMatch[1].trim() : brainOut.text;

const jpookText = jpookMatch ? jpookMatch[1].trim() : "จัดเต็มไอเดียสร้างสรรค์พร้อมลุยตลาดจ้า!";



let imageUrl: string | null = null;

if (imgIdeaMatch) {

const engPrompt = imgIdeaMatch[1].trim();

const seed = Math.floor(Math.random() * 1000000);

imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(engPrompt)}?width=768&height=768&seed=${seed}&nologo=true`;

agentSteps.push(`🎨 เจ๊ปุ๊ก สั่ง Image AI สร้างภาพประกอบประจำโปรเจกต์เรียบร้อย`);

}



// ขั้นตอนที่ 2: น้องมะลิรวบรวมผลงานและสร้างไฟล์ส่งมอบ (สลับคีย์อัตโนมัติหากคีย์แรกเต็ม)

agentSteps.push(`📦 [2/2] น้องมะลิ รวบรวมสรุปและจัดทำไฟล์ส่งมอบ...`);

const maliOut = await callGemini(

apiKeys,

'คุณคือ "น้องมะลิ" เลขานุการส่วนตัวที่ละเอียดรอบคอบ มีหน้าที่รวบรวมงานของพี่วินและเจ๊ปุ๊กให้เป็นระเบียบเรียบร้อย พร้อมสร้างไฟล์ใช้งานจริง',

`โจทย์หลักจากผู้ใช้: "${taskGoal}"



ข้อมูลโครงสร้างจากพี่วิน:

${pwinText}



ไอเดียสร้างสรรค์จากเจ๊ปุ๊ก:

${jpookText}



จงสร้างเอกสารสรุปแผนงานฉบับสมบูรณ์ที่รวมผลงานของทั้งทีมเข้าด้วยกัน (หากเหมาะเป็นหน้าเว็บให้ตั้งชื่อไฟล์ index.html หากเหมาะเป็นตารางให้ตั้งชื่อไฟล์ .csv หรือหากเป็นแผนงานให้ตั้งชื่อไฟล์ แผนงานทีม_AI.md) โดยครอบเนื้อหาไฟล์ทั้งหมดด้วยแท็ก:

[DOWNLOAD_FILE:ชื่อไฟล์.นามสกุล]

เนื้อหาไฟล์ที่สมบูรณ์ครบถ้วน 100%

[/DOWNLOAD_FILE]

ห้ามใส่ \`\`\` ล้อมรอบแท็ก [DOWNLOAD_FILE] และด้านนอกแท็กให้เขียนรายงานสั้นๆ ในนามทีมผู้ช่วยทั้ง 3 คน`,

false,

4096

);



agentSteps.push(`✅ ทีมผู้ช่วยส่งมอบผลงานครบสมบูรณ์ 100%`);



const teamTranscript = [

`📋 **รายงานการทำงานร่วมกันของทีมผู้ช่วยส่วนตัว**`,

``,

`1️⃣ **พี่วิน (วางโครงสร้าง & กลยุทธ์):**`,

pwinText,

``,

`2️⃣ **เจ๊ปุ๊ก (ไอเดียสร้างสรรค์ & จุดขาย):**`,

jpookText,

``,

`3️⃣ **น้องมะลิ (สรุปผล & จัดทำไฟล์ส่งมอบ):**`,

maliOut.text,

].join("\n");



return {

reply: teamTranscript,

imageUrl,

sources: brainOut.sources,

agentSteps,

};

}



async function runWebSearchWorker(searchQuery: string, apiKeys: string[]) {

const out = await callGemini(

apiKeys,

"You are a Web Search & Fact-Checking AI Worker.",

`Search the web for the latest real-time information about: "${searchQuery}". Summarize key facts, numbers, and dates clearly in Thai.`,

true,

2048

);

return { rawSummary: out.text, sources: out.sources, keyIndexUsed: out.keyIndexUsed };

}



async function runImageWorker(englishPrompt: string) {

const cleanPrompt = englishPrompt.replace(/^["']|["']$/g, "").trim();

const seed = Math.floor(Math.random() * 1000000);

const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=768&height=768&seed=${seed}&nologo=true`;

return { promptUsed: cleanPrompt, imageUrl };

}



async function runFileBuilderWorker(filename: string, spec: string, apiKeys: string[]) {

const out = await callGemini(

apiKeys,

"You are a Production File & Code Generator Worker AI. Output ONLY raw file content without markdown fences.",

`Create complete ready-to-use content for file "${filename}". Requirements: ${spec}`,

false,

8192

);

const content = out.text.replace(/^```[a-zA-Z0-9]*\n?/, "").replace(/\n?```$/, "").trim();

return { filename: filename.trim(), content, keyIndexUsed: out.keyIndexUsed };

}



async function synthesizeAgentResponse(

friendName: string,

userOriginalText: string,

toolSummary: string,

apiKeys: string[],

isDetailedSummary = false

): Promise<string> {

const synthPrompt = isDetailedSummary

? `คุณคือ "${friendName}" ผู้ช่วยส่วนตัวของผู้ใช้

ผู้ใช้ถามว่า: "${userOriginalText}"

ผลลัพธ์จากการค้นหาเว็บล่าสุด:

---

${toolSummary}

---

จงสรุปคำตอบให้ชัดเจน อ่านง่าย ตามบุคลิกของคุณ (ห้ามใส่แท็ก [AGENT_TOOL])`

: `คุณคือ "${friendName}" ผู้ช่วยส่วนตัวของผู้ใช้

ผู้ใช้สั่งงานว่า: "${userOriginalText}"

AI Worker ทำงานเสร็จแล้ว: ${toolSummary}

จงตอบกลับผู้ใช้สั้นๆ (1-3 ประโยค) ตามบุคลิกของคุณ เพื่อรายงานว่าสร้างผลงานเสร็จแล้ว (ห้ามใส่แท็ก [AGENT_TOOL])`;



try {

const out = await callGemini(apiKeys, `คุณคือ ${friendName}`, synthPrompt, false, 2048);

if (out.text) return out.text;

} catch (_) {}



return toolSummary || "เรียบร้อยแล้วค่ะ/ครับ จัดการประสานงานให้เสร็จสมบูรณ์แล้ว!";

}



Deno.serve(async (req: Request) => {

if (req.method === "OPTIONS") {

return new Response("ok", { headers: corsHeaders });

}



try {

const authHeader = req.headers.get("Authorization");

if (!authHeader) {

return new Response(JSON.stringify({ error: "Missing Authorization header" }), {

status: 401,

headers: { ...corsHeaders, "Content-Type": "application/json" },

});

}



const supabaseClient = createClient(

Deno.env.get("SUPABASE_URL") ?? "",

Deno.env.get("SUPABASE_ANON_KEY") ?? "",

{ global: { headers: { Authorization: authHeader } } }

);



const { data: { user }, error: userErr } = await supabaseClient.auth.getUser();

if (userErr || !user) {

return new Response(JSON.stringify({ error: "Unauthorized user" }), {

status: 401,

headers: { ...corsHeaders, "Content-Type": "application/json" },

});

}



const apiKeys = getAvailableGeminiKeys();

if (apiKeys.length === 0) {

return new Response(JSON.stringify({ error: "Missing GEMINI_API_KEY in Secrets" }), {

status: 500,

headers: { ...corsHeaders, "Content-Type": "application/json" },

});

}



const body = await req.json();

const friendName = String(body.friendName || "น้องมะลิ");

const contents = Array.isArray(body.contents) ? body.contents.slice(-8) : [];



const lastUserMsg = contents[contents.length - 1];

const lastUserText =

lastUserMsg?.parts?.find((p: any) => typeof p.text === "string")?.text || "";



// ตรวจจับคำสั่งให้ทีมผู้ช่วยทั้ง 3 คนประสานงานส่งต่องานกันโดยตรง

if (lastUserText && isTeamCollaborationRequest(lastUserText)) {

const teamResult = await runTeamCollaborationPipeline(friendName, lastUserText, apiKeys);

return new Response(JSON.stringify(teamResult), {

status: 200,

headers: { ...corsHeaders, "Content-Type": "application/json" },

});

}



// ขั้นตอนที่ 1: ผู้ช่วยส่วนตัววิเคราะห์คำสั่ง (สลับคีย์อัตโนมัติถ้าติดโควตา)

const { data: planResult, keyIndexUsed } = await fetchGeminiWithKeyRotation(

{

systemInstruction: { parts: [{ text: getAgentOrchestratorPrompt(friendName) }] },

contents,

generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },

},

apiKeys

);



const agentDecision = planResult?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

const agentSteps: string[] = [

`🧠 ${friendName} วิเคราะห์คำสั่งเรียบร้อย (API Key #${keyIndexUsed}/${apiKeys.length})`,

];



// เครื่องมือที่ 0: เรียกประชุมทีมทั้ง 3 คน

const teamToolMatch = agentDecision.match(/\[AGENT_TOOL:team_collab\|([^\]]+)\]/i);

if (teamToolMatch) {

const teamGoal = teamToolMatch[1].trim();

const teamResult = await runTeamCollaborationPipeline(friendName, teamGoal, apiKeys);

return new Response(JSON.stringify(teamResult), {

status: 200,

headers: { ...corsHeaders, "Content-Type": "application/json" },

});

}



// เครื่องมือที่ 1: ค้นหาเว็บล่าสุด

const searchToolMatch = agentDecision.match(/\[AGENT_TOOL:web_search\|([^\]]+)\]/i);

if (searchToolMatch) {

const searchQuery = searchToolMatch[1].trim();

agentSteps.push(`🌐 ${friendName} สั่งค้นหาเว็บ: "${searchQuery}"`);



const workerOut = await runWebSearchWorker(searchQuery, apiKeys);

agentSteps.push(`🔎 พบข้อมูลล่าสุดจากอินเทอร์เน็ต (${workerOut.sources.length} แหล่งอ้างอิง)`);



const finalReply = await synthesizeAgentResponse(

friendName,

lastUserText,

workerOut.rawSummary,

apiKeys,

true

);



return new Response(

JSON.stringify({ reply: finalReply, sources: workerOut.sources, agentSteps }),

{ status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }

);

}



// เครื่องมือที่ 2: สร้างรูปภาพ

const imgToolMatch = agentDecision.match(/\[AGENT_TOOL:generate_image\|([^\]]+)\]/i);

if (imgToolMatch) {

const englishPrompt = imgToolMatch[1].trim();

agentSteps.push(`📡 ${friendName} ส่งคำสั่งไปยัง Image Generator AI...`);



const workerOut = await runImageWorker(englishPrompt);

agentSteps.push(`🎨 Image Generator AI สร้างภาพสำเร็จ`);



const finalReply = await synthesizeAgentResponse(

friendName,

lastUserText,

`สร้างรูปภาพด้วย Prompt: "${workerOut.promptUsed}"`,

apiKeys,

false

);



return new Response(

JSON.stringify({ reply: finalReply, imageUrl: workerOut.imageUrl, agentSteps }),

{ status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }

);

}



// เครื่องมือที่ 3: สร้างไฟล์ / เว็บ / โค้ด

const fileToolMatch = agentDecision.match(/\[AGENT_TOOL:generate_file\|([^|\]]+)\|([^\]]+)\]/i);

if (fileToolMatch) {

const filename = fileToolMatch[1].trim();

const fileSpec = fileToolMatch[2].trim();

agentSteps.push(`📡 ${friendName} ส่งสเปกงานไปยัง File & Code Builder AI (${filename})...`);



const workerOut = await runFileBuilderWorker(filename, fileSpec, apiKeys);

agentSteps.push(`📦 สร้างไฟล์ ${workerOut.filename} สมบูรณ์ 100%`);



const finalReply = await synthesizeAgentResponse(

friendName,

lastUserText,

`สร้างไฟล์ชื่อ "${workerOut.filename}" สำเร็จแล้ว`,

apiKeys,

false

);



const combinedReply = `${finalReply}\n[DOWNLOAD_FILE:${workerOut.filename}]\n${workerOut.content}\n[/DOWNLOAD_FILE]`;



return new Response(

JSON.stringify({ reply: combinedReply, agentSteps }),

{ status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }

);

}



// ตอบกลับโดยตรง

return new Response(

JSON.stringify({

reply: agentDecision,

agentSteps: [`💬 ${friendName} ตอบกลับโดยตรง (Key #${keyIndexUsed})`],

}),

{ status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }

);

} catch (err: any) {

return new Response(JSON.stringify({ error: err?.message || String(err) }), {

status: 500,

headers: { ...corsHeaders, "Content-Type": "application/json" },

});

}

});
