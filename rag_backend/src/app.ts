import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes";
import personalizationRoutes from "./routes/personalizationRoutes";
import employeeRoutes from "./routes/employeeRoutes";
import formSubmissionRoutes from "./routes/formSubmissionRoutes";
import mailRoutes from "./routes/mailRoutes";
import chatRoutes from "./routes/chatRoutes";
import cookieParser from "cookie-parser";

const app = express();

app.use(cors());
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
app.use("/api", formSubmissionRoutes);
app.use("/api", mailRoutes);
app.use("/api", chatRoutes);

export default app;
