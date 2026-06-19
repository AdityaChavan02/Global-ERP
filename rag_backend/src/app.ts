import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes";
import personalizationRoutes from "./routes/personalizationRoutes";
import employeeRoutes from "./routes/employeeRoutes";
import employeeQueryRoutes from "./routes/employeeQueryRoutes";
import exportVendorRoutes from "./routes/exportVendorRoutes";
import formSubmissionRoutes from "./routes/formSubmissionRoutes";
import mailRoutes from "./routes/mailRoutes";
import procurementRoutes from "./routes/procurementRoutes";
import inquiryRoutes from "./routes/inquiryRoutes";
// import vendorRoutes from "./routes/vendorRoutes"; // Disabled: Duplicate route with expiry bypass
import chatRoutes from "./routes/chatRoutes";
// import assetRoutes from "./routes/assetRoutes";
import ragRoutes from "./routes/ragRoutes";
import currencyRoutes from "./routes/currencyRoutes";
import firestoreTestRoutes from "./routes/firestoreTestRoutes";
import fileStorageRoutes from "./routes/fileStorageRoutes";
import storageOnlyRoutes from "./routes/storageOnlyRoutes";
import ragIsCodeRoutes from "./routes/rag.routes";
import offerLetterRoutes from "./routes/offerLetterRoutes";
import cookieParser from "cookie-parser";

const app = express();
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cookieParser());

// Add a simple test route so we can verify the backend is running
app.get("/api/test", (req, res) => {
  res.json({ message: "Backend is connected and working perfectly!" });
});

app.use("/api", authRoutes);
app.use("/api", personalizationRoutes);
app.use("/api", employeeRoutes);
app.use("/api", employeeQueryRoutes);
app.use("/api", exportVendorRoutes);
app.use("/api", formSubmissionRoutes);
// app.use("/api", vendorRoutes); // Disabled: Duplicate route with expiry bypass
app.use("/api", procurementRoutes);
app.use("/api", mailRoutes);
app.use("/api", inquiryRoutes);
app.use("/api", chatRoutes);
// app.use("/api", assetRoutes);
app.use("/api", ragRoutes);
app.use("/api/currency", currencyRoutes);
app.use("/api", firestoreTestRoutes);
app.use("/api", fileStorageRoutes);
app.use("/api", storageOnlyRoutes); // Storage ONLY (no Firestore)
app.use("/api/rag", ragIsCodeRoutes);
app.use("/api", offerLetterRoutes);

export default app;

