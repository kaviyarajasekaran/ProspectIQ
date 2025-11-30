import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
const app = express();

import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.static(path.join(__dirname, "../frontend")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

app.use(bodyParser.json());
app.use(cors());

// ------------ SCORING HELPERS ------------
function companySizeScore(size) {
  if (!size) return 0;
  if (size === "1-10") return 5;
  if (size === "11-50") return 10;
  if (size === "51-200") return 15;
  if (size === "201-1000") return 20;
  if (size === "1000+") return 25;
  return 0;
}

function budgetScore(b) {
  if (!b) return 0;
  if (b === "<$5k") return 5;
  if (b === "$5k–$20k" || b === "Medium") return 10;
  if (b === "$20k–$50k") return 15;
  if (b === ">$50k" || b === "High") return 25;
  if (b === "Undisclosed") return 5;
  return 0;
}

function urgencyScore(u) {
  if (!u) return 0;
  if (/immediate/i.test(u)) return 25;
  if (/1-3|1 to 3|1 – 3/i.test(u)) return 15;
  if (/3-6|3 to 6/i.test(u)) return 8;
  if (/6\+|6 \+|6 months/i.test(u)) return 3;
  return 0;
}

function decisionMakerScore(dm) {
  if (!dm) return 0;
  if (/I am/i.test(dm)) return 25;
  if (/Director|Head|CRO|VP/i.test(dm)) return 20;
  if (/Manager/i.test(dm)) return 10;
  if (/Procurement|Other/i.test(dm)) return 5;
  return 0;
}

function integrationScore(integration) {
  if (!integration) return 0;
  if (integration === "None") return 0;
  return 10;
}

function solutionScore(solution) {
  if (!solution) return 0;
  if (/Lead gen/i.test(solution)) return 15;
  if (/CRM|Automation/i.test(solution)) return 10;
  if (/Helpdesk|Analytics/i.test(solution)) return 5;
  return 5;
}

function monthlyLeadsScore(value) {
  if (!value) return 0;
  if (value === "<50") return 2;
  if (value === "50-200") return 6;
  if (value === "200-1000") return 12;
  if (value === "1000+") return 20;
  return 0;
}

// ------------ INPUT NORMALIZER ------------
function normalize(value = "") {
  if (!value) return "";

  const v = value.toString().trim().toLowerCase();

  // Industry
  if (["saas", "saaas", "sass"].includes(v)) return "SaaS";
  if (["ecom", "ecommerce"].includes(v)) return "Ecommerce";
  if (["edu", "education"].includes(v)) return "Education";
  if (["health", "healthcare"].includes(v)) return "Healthcare";
  if (["finance", "fin", "fintech"].includes(v)) return "Finance";

  // Budget
  if (["low", "lo"].includes(v)) return "Low";
  if (["medium", "med", "mid"].includes(v)) return "Medium";
  if (["high", "hig", "hi"].includes(v)) return "High";

  // Urgency numbers → text
  if (["1", "immediate"].includes(v)) return "Immediate";
  if (["2", "3", "1-3", "1 to 3"].includes(v)) return "1-3 months";
  if (["4", "5", "3-6", "3 to 6"].includes(v)) return "3-6 months";

  // Role
  if (["you", "me"].includes(v)) return "You";
  if (["manager", "mgr"].includes(v)) return "Manager";
  if (["director", "head"].includes(v)) return "Director";
  if (["c", "c level", "c-level"].includes(v)) return "C-level";

  // Yes/No
  if (["yes", "y"].includes(v)) return "Yes";
  if (["no", "n"].includes(v)) return "No";

  return value;
}

// ------------ MAIN SCORING ENGINE ------------
function calculateLeadScore(lead) {
  let score = 0;

  // --- Industry ---
  const industryScore = {
    saas: 15,
    finance: 15,
    healthcare: 15,
    ecommerce: 10,
    education: 10,
    other: 5
  };
  score += industryScore[lead.industry?.toLowerCase()] || 5;

  // --- Company Size ---
  const companySizeMap = {
    "1-10": 2,
    "11-50": 8,
    "51-200": 15,
    "200+": 20
  };
  score += companySizeMap[lead.company_size] || 5;

  // --- Budget ---
  const budgetMap = {
    high: 20,
    medium: 10,
    low: 5
  };
  score += budgetMap[lead.budget?.toLowerCase()] || 5;

  // --- Urgency ---
  const urgencyMap = {
    "immediate": 20,
    "1-3 months": 12,
    "3-6 months": 5
  };
  score += urgencyMap[lead.urgency?.toLowerCase()] || 5;

  // --- Role Power ---
  const roleMap = {
    "c-level": 15,
    "director": 12,
    "manager": 7,
    "you": 3,
    "staff": 3
  };
  score += roleMap[lead.role?.toLowerCase()] || 3;

  // --- Timeframe ---
  const timeframeMap = {
    "now": 10,
    "1-3 months": 6,
    "3-6 months": 3
  };
  score += timeframeMap[lead.timeframe?.toLowerCase()] || 3;

  // --- Bonus: Behavior ---
  if (lead.pageBehavior.timeOnPage >= 60) score += 5;
  if (lead.integrations && lead.integrations.toLowerCase() !== "no") score += 3;
  if (lead.challenges && lead.challenges.length > 10) score += 2;

  return Math.min(score, 100);
}

function getLeadCategory(score) {
  if (score >= 75) return "Hot";
  if (score >= 45) return "Warm";
  return "Cold";
}

// ------------ API: /evaluate ------------
app.post('/evaluate', (req, res) => {
  const b = req.body;

const inputs = {
  industry: b.industry,
  companySize: Number(b.company_size || b.companySize),
  budget: b.budget,
  urgency: b.urgency,
  role: b.role,
  integrationNeeded: b.integrations
};

const result = computeScore(inputs);
return res.json(result);

  return res.json(result);
});

// ------------ API: /summary ------------
app.post('/summary', (req, res) => {
  const answers = req.body.answers || {};
  const evaluation = req.body.evaluation || computeScore(answers);

  let lines = [];
  lines.push(`✅ Lead Summary`);
  lines.push(`Name: ${answers.full_name || "—"}`);
  lines.push(`Email: ${answers.email || "—"}`);
  lines.push(`Company: ${answers.company_domain || "—"}`);
  lines.push(`Industry: ${answers.industry || "—"}`);
  lines.push(`Size: ${answers.company_size || "—"}`);
  lines.push("");
  lines.push(`Use case: ${answers.solution || "—"} `);
  lines.push(`Pain point: ${answers.pain_short || "—"}`);
  lines.push(`Budget: ${answers.budget || "—"}`);
  lines.push(`Timeline: ${answers.urgency || "—"}`);
  lines.push("");
  lines.push(`📊 Score: ${evaluation.score} / 100 — ${evaluation.category}`);
  lines.push("");
  lines.push(`Drivers:`);
  evaluation.breakdown.forEach(c => {
    lines.push(`- ${c.key}: ${c.value} pts`)
});

  lines.push("");
  lines.push(`Recommended next step:`);
  if (evaluation.category === "Hot") {
    lines.push(`👉 Book immediate discovery call`);
  } else if (evaluation.category === "Warm") {
    lines.push(`👉 Send tailored email with demo link`);
  } else {
    lines.push(`👉 Add to nurture + send resources`);
  }

  return res.json({
    summary_text: lines.join("\n"),
    evaluation
  });
});

function computeScore(answers) {

  const industry = normalize(answers.industry);
  const budget = normalize(answers.budget);
  const urgency = normalize(answers.urgency);
  const role = normalize(answers.role);
  const integrations = normalize(answers.integrationNeeded);
  const companySize = Number(answers.companySize);

  let score = 0;
  let breakdown = [];
  let insights = [];

  // Industry
  const industryScores = {
    "Finance": 15,
    "SaaS": 15,
    "Ecommerce": 10,
    "Healthcare": 10,
    "Education": 5
  };
  const indScore = industryScores[industry] || 0;
  score += indScore;
  breakdown.push({ key: "Industry", value: indScore });

  // Company size
  let companyPts = 0;
  if (companySize <= 10) companyPts = 2;
  else if (companySize <= 50) companyPts = 8;
  else if (companySize <= 200) companyPts = 15;
  else companyPts = 20;
  score += companyPts;
  breakdown.push({ key: "Company Size", value: companyPts });

  // Budget
  const budgetScores = {
    "Low": 5,
    "Medium": 10,
    "High": 20
  };
  const budPts = budgetScores[budget] || 0;
  score += budPts;
  breakdown.push({ key: "Budget", value: budPts });

  // Urgency
  const urgencyScores = {
    "Immediate": 20,
    "1-3 months": 10,
    "3-6 months": 5
  };
  const urgPts = urgencyScores[urgency] || 0;
  score += urgPts;
  breakdown.push({ key: "Urgency", value: urgPts });

  // Decision Maker
  const roleScores = {
    "You": 5,
    "Manager": 10,
    "Director": 15,
    "C-level": 20
  };
  const rolePts = roleScores[role] || 0;
  score += rolePts;
  breakdown.push({ key: "Decision Maker", value: rolePts });

  // Integrations
  const intPts = integrations === "Yes" ? 10 : 0;
  score += intPts;
  breakdown.push({ key: "Integrations Needed", value: intPts });

  // Category
  let category = "🧊 Low Potential Lead";
  if (score >= 75) category = "🔥 High Potential Lead";
  else if (score >= 45) category = "⚡ Medium Potential Lead";

  // Insights
  if (budget === "Low") insights.push("Budget is low — reduces closing chance.");
  if (companySize > 200) insights.push("Large organization — higher potential revenue.");
  if (urgency === "Immediate") insights.push("High urgency — follow up fast.");
  if (integrations === "Yes") insights.push("They require integrations — higher dependency.");

  return {
    score,
    category,
    breakdown,
    insights
  };
}


app.post("/api/lead", (req, res) => {
  const lead = req.body;

  const inputs = {
    industry: lead.industry,
    companySize: Number(lead.companySize),
    budget: lead.budget,
    urgency: lead.urgency,
    role: lead.role,
    integrationNeeded: lead.integrations,
  };

  const result = computeScore(inputs);
  res.json(result);
});

// === SHOW FINAL END CARD ===
function showFinalEndCard() {
  const endCard = `
🎉 **Lead Qualification Complete!**

Thank you, ${lead.name}!  
Your data has been processed and submitted. 🚀

📊 **Final Summary**
• Lead Score: ${lead.score}
• Potential: ${lead.category}
• Confidence: ${lead.confidence}%

🔽 **Options**
🔄 Restart  
📥 Download Report  
📤 Share to CRM
`;

  addMessage(endCard);

  // After showing message, add interactive buttons
  addEndButtons();
}

function addEndButtons() {
  const div = document.createElement("div");
  div.className = "bot-msg card-buttons";

  div.innerHTML = `
    <button class="card-btn" onclick="restartBot()">🔄 Restart</button>
    <button class="card-btn" onclick="downloadPDF()">📥 Download PDF</button>
    <button class="card-btn" onclick="shareToCRM()">📤 Share</button>
  `;

  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// Restart conversation without refreshing
function restartBot() {
  step = 0;
  lead = {}; 
  chatBox.innerHTML = "";
  startConversation();
}

// Placeholder functions (backend optional)
function downloadPDF() {
  addMessage("📄 PDF report downloaded (demo).");
}
function shareToCRM() {
  addMessage("📤 Shared to CRM (demo).");
}

// ------------ START SERVER ------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
