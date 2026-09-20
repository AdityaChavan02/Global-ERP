import "dotenv/config";
import { generateRawEmbeddings } from "../src/services/rag/databaseService/embeddingService";
import { pcaService } from "../src/services/rag/databaseService/pcaService";

const SAMPLE_TEXTS = [
  // Construction & Civil Engineering
  "The structural design requirements for high-rise buildings must comply with building codes.",
  "Concrete compressive strength testing must be performed on day 7 and day 28 of curing.",
  "Foundation design depends on geotechnical soil investigation and bearing capacity analysis.",
  "Steel reinforcement bars should be laid out in a grid pattern to increase tensile strength.",
  "Pre-stressed concrete beams are used to span longer distances in commercial bridges.",
  "Excavation depth for the basement must be supported by shoring walls or sheet piles.",
  "Retaining walls prevent soil sliding and lateral pressure from collapsing the excavation site.",
  "Seismic design parameters dictate the maximum lateral force a concrete frame can withstand.",
  "Waterproofing of the basement floor slab requires a thick bituminous membrane sheet.",
  "The roof truss layout is engineered to support structural dead loads and environmental wind loads.",

  // HR & Administration
  "Employees are entitled to 15 days of annual paid leave after completing one year of service.",
  "The company health insurance policy covers outpatient medical consultations and dental checkups.",
  "New hire onboarding includes workstation setup, email creation, and policy acknowledgement.",
  "Performance evaluation reviews are conducted bi-annually in June and December.",
  "Sick leave requires a valid medical certificate if it exceeds two consecutive working days.",
  "The code of conduct defines professional standards, anti-harassment rules, and IT usage guidelines.",
  "Maternity leave benefits provide up to 26 weeks of paid leave for female employees.",
  "Work from home options are subject to manager approval and operational requirements.",
  "Travel reimbursement requests must be submitted with original receipts within 30 days.",
  "Training sessions on cybersecurity awareness are mandatory for all administrative staff.",

  // Procurement & Finance
  "Purchase orders are generated after vendor quotations are reviewed and approved by management.",
  "Invoices must match the purchase order items and quantities before finance issues payment.",
  "Vendor verification requires verifying GST registration, PAN card, and active bank account.",
  "The standard payment term for sub-contractors is net 45 days after invoice submission.",
  "Quotations from at least three independent suppliers are required for orders exceeding 50,000.",
  "Procurement audits verify that fair bidding procedures were followed for material supply.",
  "Currency fluctuations affect material import costs and budget forecasts for overseas steel.",
  "Depreciation of construction equipment is calculated annually using the straight-line method.",
  "The project budget allocates a 10% contingency fund for unexpected material price increases.",
  "Expense reports must be verified by the department head and audited by accounting.",

  // Export & Logistics
  "Bill of lading is the primary document issued by the carrier acknowledging receipt of cargo.",
  "Customs clearance requires a commercial invoice, packing list, and certificate of origin.",
  "Shipping containers must be sealed at the warehouse before transport to the sea port.",
  "Incoterms define whether the buyer or seller is responsible for shipping costs and insurance.",
  "Air freight is preferred for urgent spare parts despite having higher costs per kilogram.",
  "Ocean freight shipping routes are optimized to avoid high-risk zones and reduce fuel consumption.",
  "Logistics coordination tracks container location, customs status, and final delivery dispatch.",
  "Export duties and local import taxes vary depending on the harmonized system commodity code.",
  "Hazardous material transport requires special packaging, labeling, and safety declarations.",
  "Demurrage charges apply if containers are not cleared and picked up within the free storage period.",

  // Project Management
  "Milestone achievements are tracked on the master schedule to ensure timely project delivery.",
  "Daily progress reports outline activities completed, labor count, and equipment utilization.",
  "Change order requests document modifications to the original scope of work and price impacts.",
  "Risk mitigation strategies identify potential project bottlenecks like weather or labor shortages.",
  "Quality assurance inspections verify that steel fabrication matches the engineering drawing drawings.",
  "The critical path method is used to identify the sequence of tasks that determines project duration.",
  "Stakeholder weekly meetings review budget variance, safety records, and upcoming construction phases.",
  "Safety inductions are mandatory for all engineers, workers, and visitors entering the construction site.",
  "Subcontractor coordination ensures that electrical, plumbing, and structural works do not overlap.",
  "As-built drawings represent the final dimensions of the structure after construction modifications."
];

// Duplicate sample texts with slight modifications to get a larger and more robust training dataset
function buildTrainingCorpus(baseTexts: string[], targetCount: number): string[] {
  const corpus: string[] = [];
  const modifiers = [
    "Specifically, ", "Regarding this, ", "Generally speaking, ", "As noted before, ",
    "To ensure quality, ", "According to regulations, ", "In this regard, ", "Furthermore, ",
    "In addition, ", "For instance, "
  ];

  while (corpus.length < targetCount) {
    const baseText = baseTexts[corpus.length % baseTexts.length];
    const modifier = modifiers[Math.floor(corpus.length / baseTexts.length) % modifiers.length];
    corpus.push(modifier + baseText);
  }
  return corpus;
}

async function main() {
  console.log("=== PCA MODEL TRAINING START ===");
  
  // SVD requires at least (dimensions + 1) samples
  const targetDims = pcaService.getTargetDimensions();
  const originalDims = pcaService.getOriginalDimensions();
  const minSamples = targetDims + 50; 
  console.log(`Configured Original Dimensions: ${originalDims}`);
  console.log(`Configured Target Dimensions: ${targetDims}`);
  console.log(`Minimum training samples needed: ${minSamples}`);

  const trainingCorpus = buildTrainingCorpus(SAMPLE_TEXTS, minSamples);
  console.log(`Generated training corpus of ${trainingCorpus.length} text samples.`);

  console.log("Generating raw embeddings for training (this may take a minute)...");
  const startTime = Date.now();
  const rawEmbeddings = await generateRawEmbeddings(trainingCorpus, 150);
  console.log(`Generated ${rawEmbeddings.length} embeddings. Time taken: ${((Date.now() - startTime) / 1000).toFixed(2)}s`);

  if (rawEmbeddings.length === 0) {
    throw new Error("No embeddings generated. Training aborted.");
  }

  console.log("Training PCA model...");
  const modelJson = pcaService.train(rawEmbeddings, targetDims);

  console.log("Saving trained model to disk...");
  pcaService.saveModel(modelJson);

  console.log("=== PCA MODEL TRAINING COMPLETE ===");
}

main().catch((err) => {
  console.error("=== PCA MODEL TRAINING FATAL ERROR ===");
  console.error(err);
  process.exit(1);
});
